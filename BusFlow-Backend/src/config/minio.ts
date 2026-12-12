import { Injectable } from '@nestjs/common';
import { Client } from 'minio';
import { loadEnv } from './env';

/**
 * MinIO / S3-compatible object storage wrapper for E-Ticket PDFs and backups.
 */
@Injectable()
export class MinioService {
  private readonly client: Client;
  private readonly bucket: string;

  constructor() {
    const env = loadEnv();
    this.bucket = env.MINIO_BUCKET;
    this.client = new Client({
      endPoint: env.MINIO_ENDPOINT,
      port: env.MINIO_PORT,
      useSSL: env.MINIO_USE_SSL,
      accessKey: env.MINIO_ACCESS_KEY,
      secretKey: env.MINIO_SECRET_KEY,
    });
  }

  getClient(): Client {
    return this.client;
  }

  getBucket(): string {
    return this.bucket;
  }
}
