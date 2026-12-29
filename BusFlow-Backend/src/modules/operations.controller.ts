import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ChucVu } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../config/db';
import { CurrentUser, JwtAuthGuard } from '../middleware/jwt-auth.guard';
import { JwtPayload } from './rbac/perms';

const forms = {
  complaints: [ChucVu.CSKH],
  incidents: [ChucVu.DIEU_HANH],
  checks: [ChucVu.KE_TOAN],
  expenses: [ChucVu.KE_TOAN],
  plans: [ChucVu.DIEU_HANH, ChucVu.LANH_DAO],
  maintenance: [ChucVu.DOI_XE],
};
type Kind = keyof typeof forms;
const note = z.string().trim().min(3).max(1000);
const base = z.object({ reference: z.string().uuid(), noiDung: note });
function parse<T>(schema: z.ZodType<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException('Kiểm tra mã tham chiếu, nội dung, số tiền và thời hạn');
  return result.data;
}

@UseGuards(JwtAuthGuard)
@Controller('api/v1/operations')
export class OperationsController {
  constructor(private db: PrismaService) {}

  private async check(kind: Kind, user: JwtPayload) {
    if (kind === 'complaints' && user.maKhachHang && user.vaiTro === 'HANH_KHACH') return;
    const now = new Date();
    const grant = await this.db.nguoiDungVaiTro.findFirst({
      where: {
        maNguoiDung: user.sub,
        vaiTro: user.chucVu ?? '',
        tuLuc: { lte: now },
        OR: [{ denLuc: null }, { denLuc: { gt: now } }],
        role: { quyen: { some: { quyen: kind } } },
      },
    });
    if (!grant) throw new ForbiddenException();
    const allowed: ChucVu[] = Object.prototype.hasOwnProperty.call(forms, kind) ? forms[kind] : [];
    if (!allowed.length || !user.chucVu || !(allowed.includes(user.chucVu) || user.chucVu === 'ADMIN')) {
      throw new ForbiddenException();
    }
  }

  @Get(':kind')
  async list(@Param('kind') kind: Kind, @CurrentUser() user: JwtPayload) {
    await this.check(kind, user);
    const query = { orderBy: { taoLuc: 'desc' as const }, take: 100 };
    switch (kind) {
      case 'complaints':
        return this.db.khieuNai.findMany({
          ...query,
          where: user.vaiTro === 'HANH_KHACH' ? { maKhachHang: user.maKhachHang } : {},
          select: { id: true, maVe: true, noiDung: true, taoLuc: true, ketQua: true, dongLuc: true },
        });
      case 'incidents':
        return this.db.suCoVanHanh.findMany(query);
      case 'checks':
        return this.db.doiSoatGiaoDich.findMany(query);
      case 'expenses':
        return this.db.chiPhiVanHanh.findMany(query);
      case 'plans':
        return this.db.keHoachVanTai.findMany(query);
      case 'maintenance':
        return this.db.baoTriXe.findMany(query);
    }
  }

  @Post(':kind')
  async create(@Param('kind') kind: Kind, @Body() body: unknown, @CurrentUser() user: JwtPayload) {
    await this.check(kind, user);
    const { reference, noiDung } = parse(base, body);
    const fields = { noiDung, nguoiLap: user.sub };
    switch (kind) {
      case 'complaints': {
        if (!user.maKhachHang || user.vaiTro !== 'HANH_KHACH') throw new ForbiddenException();
        const ticket = await this.db.veXe.findFirst({
          where: { maVe: reference, chiTiet: { datVe: { maKhachHang: user.maKhachHang } } },
        });
        if (!ticket) throw new ForbiddenException('Vé không thuộc tài khoản');
        return this.db.khieuNai.create({ data: { maVe: reference, maKhachHang: user.maKhachHang, noiDung } });
      }
      case 'incidents':
        return this.db.suCoVanHanh.create({ data: { ...fields, maChuyen: reference } });
      case 'checks': {
        const { refund, soTienDoiTac } = parse(
          z.object({
            refund: z.boolean(),
            soTienDoiTac: z.number().nonnegative().max(9999999999).multipleOf(0.01),
          }),
          body,
        );
        const original = refund
          ? await this.db.hoanTien.findUniqueOrThrow({ where: { maHoanTien: reference } })
          : await this.db.thanhToan.findUniqueOrThrow({ where: { maThanhToan: reference } });
        return this.db.doiSoatGiaoDich.create({
          data: {
            ...fields,
            soTienDoiTac,
            soTienHeThong: original.soTien,
            ...(refund ? { maHoanTien: reference } : { maThanhToan: reference }),
          },
        });
      }
      case 'expenses': {
        const money = parse(
          z.object({ soTien: z.number().int().positive().max(99999999999999), maChungTu: note }),
          body,
        );
        return this.db.chiPhiVanHanh.create({ data: { ...fields, ...money, maChuyen: reference } });
      }
      case 'plans': {
        if (user.chucVu === 'LANH_DAO') throw new ForbiddenException();
        const plan = parse(
          z.object({
            soChuyen: z.number().int().positive().max(10000),
            tuNgay: z.string().datetime(),
            denNgay: z.string().datetime(),
          }),
          body,
        );
        if (Date.parse(plan.denNgay) < Date.parse(plan.tuNgay))
          throw new BadRequestException('Khoảng ngày không hợp lệ');
        return this.db.keHoachVanTai.create({ data: { ...fields, ...plan, maTuyen: reference } });
      }
      default:
        throw new BadRequestException('Ghi nhận bảo trì từ hồ sơ phương tiện');
    }
  }

  @Post(':kind/:id/close')
  async close(
    @Param('kind') kind: Kind,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.check(kind, user);
    if (!user.chucVu || user.vaiTro === 'HANH_KHACH') throw new ForbiddenException();
    const data = { ...parse(z.object({ ketQua: note }), body), dongLuc: new Date() };
    return this.db.$transaction(async (tx) => {
      const where = { id, dongLuc: null };
      let count = 0;
      if (kind === 'complaints')
        count = (await tx.khieuNai.updateMany({ where, data: { ...data, nguoiXuLy: user.sub } })).count;
      else if (kind === 'incidents') count = (await tx.suCoVanHanh.updateMany({ where, data })).count;
      else if (kind === 'plans' && user.chucVu === 'LANH_DAO') {
        const decision = parse(z.object({ daDuyet: z.boolean() }), body);
        count = (
          await tx.keHoachVanTai.updateMany({
            where: { ...where, nguoiLap: { not: user.sub } },
            data: { ...data, ...decision, nguoiDuyet: user.sub },
          })
        ).count;
      } else throw new ForbiddenException();
      if (!count) throw new ConflictException('Hồ sơ không còn mở hoặc không thể tự duyệt');
      await tx.nhatKyKiemToan.create({
        data: { maNguoiDung: user.sub, hanhDong: 'CLOSE_CASE', doiTuong: kind, maDoiTuong: id },
      });
      return { id, ...data };
    });
  }
}
