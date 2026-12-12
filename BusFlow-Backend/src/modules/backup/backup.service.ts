import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import { PrismaService } from '../../config/db';
import { loadEnv } from '../../config/env';
import { MinioService } from '../../config/minio';
import { AuditService } from '../rbac/audit.service';

const execFileAsync = promisify(execFile);
const BACKUP_BUCKET = 'busflow-backups';

@Injectable()
export class BackupService {
  constructor(
    private readonly minio: MinioService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async runBackup(actorId: string) {
    const startedAt = Date.now();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const objectKey = `busflow-${stamp}.dump`;
    const tmpPath = join(tmpdir(), objectKey);
    const env = loadEnv();
    const client = this.minio.getClient();

    try {
      await execFileAsync('pg_dump', ['-Fc', '-f', tmpPath, env.DATABASE_URL], {
        timeout: 120_000,
      });

      const stat = await fs.stat(tmpPath);
      const exists = await client.bucketExists(BACKUP_BUCKET);
      if (!exists) {
        await client.makeBucket(BACKUP_BUCKET, 'us-east-1');
      }

      await client.fPutObject(BACKUP_BUCKET, objectKey, tmpPath, {
        'Content-Type': 'application/octet-stream',
      });

      const durationMs = Date.now() - startedAt;
      await this.audit.record({
        maNguoiDung: actorId,
        hanhDong: 'BACKUP_RUN',
        doiTuong: 'DatabaseBackup',
        maDoiTuong: objectKey,
        duLieuMoi: {
          bucket: BACKUP_BUCKET,
          objectKey,
          sizeBytes: stat.size,
          durationMs,
          status: 'SUCCESS',
        },
      });

      return {
        status: 'SUCCESS',
        bucket: BACKUP_BUCKET,
        objectKey,
        sizeBytes: stat.size,
        durationMs,
        createdAt: new Date().toISOString(),
      };
    } catch (err) {
      throw new InternalServerErrorException(
        `Database backup failed: ${(err as Error).message}`,
      );
    } finally {
      await fs.unlink(tmpPath).catch(() => undefined);
    }
  }

  async listBackups() {
    const client = this.minio.getClient();
    const objects: Array<{ name: string; size: number; lastModified: Date }> = [];

    const exists = await client.bucketExists(BACKUP_BUCKET);
    if (exists) {
      await new Promise<void>((resolve, reject) => {
        const stream = client.listObjectsV2(BACKUP_BUCKET, '', true);
        stream.on('data', (obj) => {
          if (obj.name) {
            objects.push({
              name: obj.name,
              size: obj.size ?? 0,
              lastModified: obj.lastModified ?? new Date(),
            });
          }
        });
        stream.on('error', reject);
        stream.on('end', () => resolve());
      });
    }

    const auditLogs = await this.prisma.nhatKyKiemToan.findMany({
      where: { hanhDong: 'BACKUP_RUN' },
      orderBy: { thoiGian: 'desc' },
      take: 50,
    });
    const auditByKey = new Map(auditLogs.map((l) => [l.maDoiTuong, l]));

    return objects
      .sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime())
      .map((obj) => {
        const log = auditByKey.get(obj.name);
        return {
          bucket: BACKUP_BUCKET,
          objectKey: obj.name,
          sizeBytes: obj.size,
          lastModified: obj.lastModified.toISOString(),
          triggeredBy: log?.maNguoiDung ?? null,
          auditId: log?.maLog ?? null,
        };
      });
  }
}
