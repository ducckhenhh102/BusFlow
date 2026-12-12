import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { loadEnv } from './env';

export const BUSFLOW_EXCHANGE = 'busflow.events';
export const BUSFLOW_DLX = 'busflow.dlx';

/**
 * Shared RabbitMQ AMQP connection and topic publisher with channel/connection lifecycle recovery,
 * finite connect/handshake timeout, and shutdown-safe in-flight cancellation.
 */
@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.ConfirmChannel | null = null;
  private connectingPromise: Promise<amqp.ConfirmChannel> | null = null;
  private isShuttingDown = false;
  private cancelInFlightConnect: (() => void) | null = null;

  async onModuleInit(): Promise<void> {
    await this.ensureConnected();
  }

  private async closeQuietly(resource: { close: () => Promise<unknown> } | null | undefined): Promise<void> {
    if (!resource) return;
    try {
      await resource.close();
    } catch {
      // ignore close errors during cleanup/shutdown
    }
  }

  private async connectWithTimeout(url: string, timeoutMs: number): Promise<amqp.ChannelModel> {
    if (this.isShuttingDown) {
      throw new Error('RabbitMqService is shutting down');
    }

    let timer: NodeJS.Timeout | undefined;
    let settled = false;

    const rawConnect = amqp.connect(url, { timeout: timeoutMs });
    // Ensure a late-resolving/late-rejecting socket after timeout or shutdown never leaks or triggers unhandledRejection
    rawConnect.then(
      (conn) => {
        if (settled) {
          void this.closeQuietly(conn);
        }
      },
      () => undefined,
    );

    try {
      return await new Promise<amqp.ChannelModel>((resolve, reject) => {
        const fail = (reason: Error) => {
          if (settled) return;
          settled = true;
          this.cancelInFlightConnect = null;
          reject(reason);
        };

        this.cancelInFlightConnect = () => fail(new Error('RabbitMqService is shutting down'));

        timer = setTimeout(() => {
          fail(new Error(`RabbitMQ connection/handshake timed out after ${timeoutMs}ms`));
        }, timeoutMs);

        rawConnect.then(
          (conn) => {
            if (settled) {
              void this.closeQuietly(conn);
              return;
            }
            settled = true;
            this.cancelInFlightConnect = null;
            resolve(conn);
          },
          (err) => fail(err instanceof Error ? err : new Error(String(err))),
        );
      });
    } finally {
      if (timer) clearTimeout(timer);
      this.cancelInFlightConnect = null;
    }
  }

  private async ensureConnected(): Promise<amqp.ConfirmChannel> {
    if (this.isShuttingDown) {
      throw new Error('RabbitMqService is shutting down');
    }
    if (this.channel && this.connection) {
      return this.channel;
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    this.connectingPromise = (async () => {
      let localConn: amqp.ChannelModel | null = null;
      let localCh: amqp.ConfirmChannel | null = null;
      try {
        const env = loadEnv();
        if (!this.connection) {
          localConn = await this.connectWithTimeout(env.RABBITMQ_URL, env.RABBITMQ_CONNECT_TIMEOUT_MS);
          if (this.isShuttingDown) {
            await this.closeQuietly(localConn);
            throw new Error('RabbitMqService is shutting down');
          }
          const conn = localConn;
          conn.on('close', () => {
            if (this.connection === conn) {
              this.connection = null;
              this.channel = null;
            }
          });
          conn.on('error', () => {
            if (this.connection === conn) {
              this.connection = null;
              this.channel = null;
            }
          });
          this.connection = conn;
        }

        localCh = await this.connection.createConfirmChannel();
        if (this.isShuttingDown) {
          await this.closeQuietly(localCh);
          await this.closeQuietly(this.connection);
          this.connection = null;
          this.channel = null;
          throw new Error('RabbitMqService is shutting down');
        }
        const ch = localCh;
        ch.on('close', () => {
          if (this.channel === ch) {
            this.channel = null;
          }
        });
        ch.on('error', () => {
          if (this.channel === ch) {
            this.channel = null;
          }
        });

        await ch.assertExchange(BUSFLOW_DLX, 'topic', { durable: true });
        await ch.assertExchange(BUSFLOW_EXCHANGE, 'topic', { durable: true });
        if (this.isShuttingDown) {
          await this.closeQuietly(ch);
          await this.closeQuietly(this.connection);
          this.connection = null;
          this.channel = null;
          throw new Error('RabbitMqService is shutting down');
        }

        this.channel = ch;
        return ch;
      } catch (err) {
        this.channel = null;
        if (this.isShuttingDown) {
          await this.closeQuietly(localCh);
          await this.closeQuietly(localConn);
        }
        throw err;
      } finally {
        this.connectingPromise = null;
      }
    })();

    return this.connectingPromise;
  }

  async getChannel(): Promise<amqp.ConfirmChannel> {
    return this.ensureConnected();
  }

  async publish(routingKey: string, payload: unknown): Promise<void> {
    const ch = await this.ensureConnected();
    const body = Buffer.from(JSON.stringify(payload));
    await new Promise<void>((resolve, reject) => {
      ch.publish(
        BUSFLOW_EXCHANGE,
        routingKey,
        body,
        { persistent: true, contentType: 'application/json' },
        (err) => {
          if (err) reject(err);
          else resolve();
        },
      );
    });
  }

  async ping(): Promise<boolean> {
    if (this.isShuttingDown) return false;
    try {
      const ch = await this.ensureConnected();
      await ch.checkExchange(BUSFLOW_EXCHANGE);
      return !this.isShuttingDown && this.connection !== null && this.channel === ch;
    } catch {
      this.channel = null;
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    this.cancelInFlightConnect?.();
    if (this.connectingPromise) {
      const timeoutMs = loadEnv().RABBITMQ_CONNECT_TIMEOUT_MS;
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([
        this.connectingPromise.catch(() => undefined),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, Math.min(timeoutMs, 1000));
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
    }
    const ch = this.channel;
    const conn = this.connection;
    this.channel = null;
    this.connection = null;
    await this.closeQuietly(ch);
    await this.closeQuietly(conn);
  }
}
