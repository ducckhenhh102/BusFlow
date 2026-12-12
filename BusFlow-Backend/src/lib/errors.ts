import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';

export function mapPrismaError(err: unknown): HttpException | null {
  if (typeof err !== 'object' || err === null) return null;
  const e = err as { code?: string; message?: string; meta?: { code?: string; target?: unknown } };
  const msg = typeof e.message === 'string' ? e.message : '';

  if (
    e.code === '23P01' ||
    (e.code === 'P2010' && e.meta?.code === '23P01') ||
    msg.includes('23P01') ||
    msg.includes('ex_chi_tiet_dat_ve_no_overlap')
  ) {
    return new ConflictException({
      code: 'SEAT_CONFLICT',
      message: 'Ghế đã được giữ hoặc bán cho chặng giao nhau',
    });
  }

  if (e.code === 'P2002') {
    return new ConflictException({
      code: 'UNIQUE_VIOLATION',
      message: 'Dữ liệu đã tồn tại trong hệ thống',
      target: e.meta?.target,
    });
  }

  if (e.code === 'P2025') {
    return new NotFoundException({ code: 'NOT_FOUND', message: 'Không tìm thấy bản ghi yêu cầu' });
  }

  if (e.code === 'P2003') {
    return new BadRequestException({ code: 'FOREIGN_KEY_VIOLATION', message: 'Tham chiếu dữ liệu không hợp lệ' });
  }

  if (e.code === 'P2023' || e.code === '22P02' || msg.includes('22P02')) {
    return new BadRequestException({ code: 'INVALID_IDENTIFIER', message: 'Mã định danh không hợp lệ' });
  }

  return null;
}
