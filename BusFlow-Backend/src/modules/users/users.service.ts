import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ChucVu, TrangThaiNhanSu } from '@prisma/client';
import { PrismaService } from '../../config/db';
import { parseDateOnlyUtc } from '../../lib/datetime';
import { AuditService } from '../rbac/audit.service';
import { CreateStaffDto, UpdateStaffDto, UpdateUserRoleDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listStaff() {
    return this.prisma.nhanVien.findMany({
      include: { nguoiDung: { select: { maNguoiDung: true, tenDangNhap: true, vaiTro: true, trangThai: true } } },
      orderBy: { hoTen: 'asc' },
    });
  }

  async createStaff(dto: CreateStaffDto, actorId: string) {
    if (dto.chucVu === ChucVu.TAI_XE && (!dto.hangBangLai || !dto.ngayHetHanBang)) {
      throw new BadRequestException('Tài xế (TAI_XE) bắt buộc phải có hạng bằng lái và ngày hết hạn bằng lái');
    }
    const created = await this.prisma.nhanVien.create({
      data: {
        hoTen: dto.hoTen,
        chucVu: dto.chucVu,
        phongBan: dto.phongBan,
        soDienThoai: dto.soDienThoai,
        hangBangLai: dto.hangBangLai ?? null,
        ngayHetHanBang: dto.ngayHetHanBang ? parseDateOnlyUtc(dto.ngayHetHanBang) : null,
        trangThaiNhanSu: TrangThaiNhanSu.DANG_LAM_VIEC,
      },
    });
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_STAFF',
      doiTuong: 'NhanVien',
      maDoiTuong: created.maNhanVien,
      duLieuMoi: created,
    });
    return created;
  }

  async updateStaff(maNhanVien: string, dto: UpdateStaffDto, actorId: string) {
    const existing = await this.prisma.nhanVien.findUnique({ where: { maNhanVien } });
    if (!existing) throw new NotFoundException('Không tìm thấy nhân viên');

    const nextChucVu = dto.chucVu ?? existing.chucVu;
    const nextHang = dto.hangBangLai !== undefined ? dto.hangBangLai : existing.hangBangLai;
    const nextHan = dto.ngayHetHanBang !== undefined ? parseDateOnlyUtc(dto.ngayHetHanBang) : existing.ngayHetHanBang;
    if (nextChucVu === ChucVu.TAI_XE && (!nextHang || !nextHan)) {
      throw new BadRequestException('Tài xế (TAI_XE) bắt buộc phải có hạng bằng lái và ngày hết hạn bằng lái');
    }

    const updated = await this.prisma.nhanVien.update({
      where: { maNhanVien },
      data: {
        ...(dto.hoTen !== undefined ? { hoTen: dto.hoTen } : {}),
        ...(dto.chucVu !== undefined ? { chucVu: dto.chucVu } : {}),
        ...(dto.phongBan !== undefined ? { phongBan: dto.phongBan } : {}),
        ...(dto.soDienThoai !== undefined ? { soDienThoai: dto.soDienThoai } : {}),
        ...(dto.hangBangLai !== undefined ? { hangBangLai: dto.hangBangLai } : {}),
        ...(dto.ngayHetHanBang !== undefined ? { ngayHetHanBang: parseDateOnlyUtc(dto.ngayHetHanBang) } : {}),
        ...(dto.trangThaiNhanSu !== undefined ? { trangThaiNhanSu: dto.trangThaiNhanSu } : {}),
      },
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_STAFF',
      doiTuong: 'NhanVien',
      maDoiTuong: maNhanVien,
      duLieuCu: { trangThaiNhanSu: existing.trangThaiNhanSu, chucVu: existing.chucVu },
      duLieuMoi: { trangThaiNhanSu: updated.trangThaiNhanSu, chucVu: updated.chucVu },
    });
    return updated;
  }

  async getExpiringLicenses(days = 30) {
    const cutoff = new Date(Date.now() + Math.max(1, days) * 24 * 3600 * 1000);
    return this.prisma.nhanVien.findMany({
      where: {
        chucVu: ChucVu.TAI_XE,
        trangThaiNhanSu: { not: TrangThaiNhanSu.NGHI_VIEC },
        ngayHetHanBang: { lte: cutoff },
      },
      orderBy: { ngayHetHanBang: 'asc' },
    });
  }

  async updateUserRole(maNguoiDung: string, dto: UpdateUserRoleDto, actorId: string) {
    const existing = await this.prisma.nguoiDung.findUnique({ where: { maNguoiDung } });
    if (!existing) throw new NotFoundException('Không tìm thấy tài khoản người dùng');

    const updated = await this.prisma.nguoiDung.update({
      where: { maNguoiDung },
      data: {
        ...(dto.vaiTro !== undefined ? { vaiTro: dto.vaiTro } : {}),
        ...(dto.trangThai !== undefined ? { trangThai: dto.trangThai } : {}),
      },
      select: { maNguoiDung: true, tenDangNhap: true, vaiTro: true, trangThai: true },
    });

    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_USER_RBAC',
      doiTuong: 'NguoiDung',
      maDoiTuong: maNguoiDung,
      duLieuCu: { vaiTro: existing.vaiTro, trangThai: existing.trangThai },
      duLieuMoi: { vaiTro: updated.vaiTro, trangThai: updated.trangThai },
    });
    return updated;
  }
}
