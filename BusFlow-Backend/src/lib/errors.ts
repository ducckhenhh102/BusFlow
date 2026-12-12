import { ConflictException, HttpException, NotFoundException } from '@nestjs/common';

export function mapPrismaError(err: unknown): HttpException | null {
  if (typeof err !== 'object' || err === null) return null;
  const e = err as { code?: string; meta?: { code?: string; target?: unknown } };
  if (e.code === 'P2002') {
    return new ConflictException({ code: 'UNIQUE_VIOLATION', message: 'Dữ liệu đã tồn tại trong hệ thống', target: e.meta?.target });
  }
  if (e.code === 'P2025') {
    return new NotFoundException({ code: 'NOT_FOUND', message: 'Không tìm thấy bản ghi yêu cầu' });
  }
  if (e.code === '23P01' || (e.code === 'P2010' && e.meta?.code === '23P01')) {
    return new ConflictException({ code: 'SEAT_CONFLICT', message: 'Ghế đã được giữ hoặc bán cho chặng giao nhau' });
  }
  return null;
}
