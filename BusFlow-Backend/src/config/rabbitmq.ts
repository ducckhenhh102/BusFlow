import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { loadEnv } from './env';

export const BUSFLOW_EXCHANGE = 'busflow.events';
export const BUSFLOW_DLX = 'busflow.dlx';

/**
 * Shared RabbitMQ AMQP connection and topic publisher.
 */
@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.ConfirmChannel | null = null;

  async onModuleInit(): Promise<void> {
    await this.ensureConnected();
  }

  private async ensureConnected(): Promise<amqp.ConfirmChannel> {
    if (this.channel) return this.channel;
    const env = loadEnv();
    this.connection = await amqp.connect(env.RABBITMQ_URL);
    this.connection.on('close', () => {
      this.connection = null;
      this.channel = null;
    });
    this.channel = await this.connection.createConfirmChannel();
    await this.channel.assertExchange(BUSFLOW_DLX, 'topic', { durable: true });
    await this.channel.assertExchange(BUSFLOW_EXCHANGE, 'topic', { durable: true });
    return this.channel;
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
    try {
      await this.ensureConnected();
      return this.connection !== null && this.channel !== null;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.channel?.close();
    } catch {
      // ignore close errors during shutdown
    }
    try {
      await this.connection?.close();
    } catch {
      // ignore close errors during shutdown
    }
    this.channel = null;
    this.connection = null;
  }
}
