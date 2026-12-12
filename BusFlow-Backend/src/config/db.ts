import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { loadEnv } from './env';

/**
 * Primary PostgreSQL connection service (expanded to PrismaClient in Task 2 once models exist).
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const env = loadEnv();
    this.pool = new Pool({ connectionString: env.DATABASE_URL });
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Read-replica PostgreSQL connection for public search and analytics queries.
 * Falls back to DATABASE_URL when DATABASE_READ_URL is not separately configured.
 */
@Injectable()
export class PrismaReadService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const env = loadEnv();
    this.pool = new Pool({ connectionString: env.DATABASE_READ_URL });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
