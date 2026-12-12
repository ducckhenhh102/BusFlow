import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { loadEnv } from './env';

export const BUSFLOW_EXCHANGE = 'busflow.events';
export const BUSFLOW_DLX = 'busflow.dlx';

/**
 * Shared RabbitMQ AMQP connection and topic publisher with channel/connection lifecycle recovery
 * and shutdown-safe in-flight connection cancellation.
 */
@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.ConfirmChannel | null = null;
  private connectingPromise: Promise<amqp.ConfirmChannel> | null = null;
  private isShuttingDown = false;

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
          localConn = await amqp.connect(env.RABBITMQ_URL);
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
    if (this.connectingPromise) {
      await this.connectingPromise.catch(() => undefined);
    }
    const ch = this.channel;
    const conn = this.connection;
    this.channel = null;
    this.connection = null;
    await this.closeQuietly(ch);
    await this.closeQuietly(conn);
  }
}
