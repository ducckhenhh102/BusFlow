import { usage, percentage } from '../analytics/occupancy';
import { Injectable } from '@nestjs/common';
import {
  KenhBan,
  LoaiHoanTien,
  TrangThaiHangKyGui,
  TrangThaiHoanTien,
  TrangThaiThanhToan,
} from '@prisma/client';
import { PrismaReadService } from '../../config/db';
import { AuditService } from '../rbac/audit.service';
import { AnalyticsQueryDto } from './analytics.dto';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prismaRead: PrismaReadService,
    private readonly audit: AuditService,
  ) {}

  private parseRange(query: AnalyticsQueryDto) {
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const to = query.to ? new Date(query.to) : new Date(Date.now() + 24 * 3600 * 1000);
    return { from, to };
  }

  async getRevenueReport(query: AnalyticsQueryDto) {
    const { from, to } = this.parseRange(query);

    const [confirmedPayments, doiSoatPayments, ticketRefunds, doiSoatRefunds, cargoRows, surchargeRows] =
      await Promise.all([
        this.prismaRead.thanhToan.findMany({
          where: {
            trangThai: TrangThaiThanhToan.THANH_CONG,
            thoiGianThanhToan: { gte: from, lte: to },
            ...(query.maTuyen ? { datVe: { chuyen: { maTuyen: query.maTuyen } } } : {}),
          },
          include: { datVe: { select: { kenhBan: true } } },
        }),
        this.prismaRead.thanhToan.findMany({
          where: {
            trangThai: TrangThaiThanhToan.DOI_SOAT,
            thoiGianThanhToan: { gte: from, lte: to },
            ...(query.maTuyen ? { datVe: { chuyen: { maTuyen: query.maTuyen } } } : {}),
          },
        }),
        this.prismaRead.hoanTien.findMany({
          where: {
            trangThai: TrangThaiHoanTien.THANH_CONG,
            loaiHoan: { not: LoaiHoanTien.DOI_SOAT_DEN_MUON },
            thoiGianCapNhat: { gte: from, lte: to },
            ...(query.maTuyen ? { datVe: { chuyen: { maTuyen: query.maTuyen } } } : {}),
          },
        }),
        this.prismaRead.hoanTien.findMany({
          where: {
            trangThai: TrangThaiHoanTien.THANH_CONG,
            loaiHoan: LoaiHoanTien.DOI_SOAT_DEN_MUON,
            thoiGianCapNhat: { gte: from, lte: to },
            ...(query.maTuyen ? { datVe: { chuyen: { maTuyen: query.maTuyen } } } : {}),
          },
        }),
        this.prismaRead.hangKyGui.findMany({
          where: {
            trangThai: { not: TrangThaiHangKyGui.DA_HUY },
            thoiGianTiepNhan: { gte: from, lte: to },
            ...(query.maTuyen ? { chuyen: { maTuyen: query.maTuyen } } : {}),
          },
          select: { phiCuoc: true },
        }),
        this.prismaRead.phuThuPhat.findMany({
          where: {
            thoiGianLap: { gte: from, lte: to },
            ...(query.maTuyen ? { chuyen: { maTuyen: query.maTuyen } } : {}),
          },
          select: { soTien: true },
        }),
      ]);

    const expenses = await this.prismaRead.chiPhiVanHanh.aggregate({
      where: { taoLuc:{gte:from,lte:to}, ...(query.maTuyen ? { chuyen:{maTuyen:query.maTuyen} } : {}) },
      _sum: {soTien:true},
    });
    const chiPhiVanHanh = Number(expenses._sum.soTien ?? 0);
    const doanhThuVeGop = confirmedPayments.reduce((s, p) => s + Number(p.soTien), 0);
    const tongHoanVe = ticketRefunds.reduce((s, r) => s + Number(r.soTien), 0);
    const doanhThuVeThuan = doanhThuVeGop - tongHoanVe;
    const doanhThuHangKyGui = cargoRows.reduce((s, c) => s + Number(c.phiCuoc), 0);
    const doanhThuPhuThuPhat = surchargeRows.reduce((s, p) => s + Number(p.soTien), 0);
    const tongDoanhThuThuan = doanhThuVeThuan + doanhThuHangKyGui + doanhThuPhuThuPhat;

    const theoKenh: Record<KenhBan, number> = {
      TRUC_TUYEN: 0,
      TAI_QUAY: 0,
      DAI_LY: 0,
    };
    for (const p of confirmedPayments) {
      theoKenh[p.datVe.kenhBan] = (theoKenh[p.datVe.kenhBan] ?? 0) + Number(p.soTien);
    }

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      doanhThuVeGop,
      tongHoanVe,
      doanhThuVeThuan,
      doanhThuHangKyGui,
      doanhThuPhuThuPhat,
      tongDoanhThuThuan,
      chiPhiVanHanh,
      sauChiPhiTrucTiep: tongDoanhThuThuan - chiPhiVanHanh,
      khoanDoiSoat: {
        count: doiSoatPayments.length,
        tongTienDoiSoat: doiSoatPayments.reduce((s, p) => s + Number(p.soTien), 0),
        tongHoanDoiSoat: doiSoatRefunds.reduce((s, r) => s + Number(r.soTien), 0),
      },
      theoKenh,
    };
  }

  async getOperationsKpi(query: AnalyticsQueryDto) {
    const { from, to } = this.parseRange(query);
    const trips = await this.prismaRead.chuyenXe.findMany({
      where: {
        trangThai: { notIn: ['NHAP', 'DA_HUY'] },
        gioKhoiHanh: { gte: from, lte: to },
        ...(query.maTuyen ? { maTuyen: query.maTuyen } : {}),
      },
      include: {
        tuyen: { include: { tuyenTrams: true } },
        xe: true,
        chiTietDatVes: {
          where: { trangThai: { in: ['DA_THANH_TOAN', 'DA_LEN_XE'] } },
          select: { thuTuLen: true, thuTuXuong: true, maGhe: true },
        },
      },
      orderBy: { gioKhoiHanh: 'desc' },
    });

    let passengerKm = 0, seatKm = 0;
    let departed = 0, onTimeDepartures = 0;
    let measuredCount = 0;
    let onTimeCount = 0;
    let missingCount = 0;

    const rows = trips.map((t) => {
      const soldSeats = new Set(t.chiTietDatVes.map((c) => c.maGhe)).size;
      const load = usage(t.tuyen, t.xe.soCho, t.chiTietDatVes);
      passengerKm += load?.passengerKm ?? 0;
      seatKm += load?.seatKm ?? 0;

      let chiSoDungGio: 'DUNG_GIO' | 'TRE' | 'CHUA_DU_LIEU' = 'CHUA_DU_LIEU';
      const xuatBenDungGio = t.gioDiThucTe ? t.gioDiThucTe.getTime() - t.gioKhoiHanh.getTime() <= 300000 : null;
      if (xuatBenDungGio !== null) {
        departed++;
        if (xuatBenDungGio) onTimeDepartures++;
      }
      if (t.gioDiThucTe === null || t.gioDenThucTe === null) {
        chiSoDungGio = 'CHUA_DU_LIEU';
        missingCount += 1;
      } else {
        measuredCount += 1;
        const delayMinutes = (t.gioDenThucTe.getTime() - t.gioDenDuKien.getTime()) / 60000;
        if (delayMinutes <= 15) {
          chiSoDungGio = 'DUNG_GIO';
          onTimeCount += 1;
        } else {
          chiSoDungGio = 'TRE';
        }
      }

      return {
        maChuyen: t.maChuyen,
        maTuyenCode: t.tuyen.maTuyenCode,
        bienSo: t.xe.bienSo,
        gioKhoiHanh: t.gioKhoiHanh,
        trangThai: t.trangThai,
        soldSeats,
        totalSeats: t.xe.soCho,
        load,
        tyLeLapDay: load?.percent ?? null,
        chiSoDungGio, xuatBenDungGio,
      };
    });

    return {
      tyLeLapDayTrungBinh: percentage(passengerKm, seatKm),
      passengerKm, seatKm, missingDistanceCount: rows.filter(row => !row.load).length,
      tyLeXuatBenDungGio: percentage(onTimeDepartures,departed),
      tyLeDungGio: measuredCount > 0 ? Math.round((onTimeCount / measuredCount) * 10000) / 100 : null,
      chuyenChuaDuDuLieuCount: missingCount,
      trips: rows,
    };
  }

  async exportCsv(query: AnalyticsQueryDto, actorId: string): Promise<string> {
    const rev = await this.getRevenueReport(query);
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'EXPORT_REPORT',
      doiTuong: 'AnalyticsReport',
      maDoiTuong: `${rev.from}_${rev.to}`,
      duLieuMoi: { maTuyen: query.maTuyen ?? 'ALL', tongDoanhThuThuan: rev.tongDoanhThuThuan },
    });

    const lines = [
      'ChiTieu,GiaTriVND',
      'ChiPhiVanHanh,' + rev.chiPhiVanHanh,
      'SauChiPhiTrucTiep,' + rev.sauChiPhiTrucTiep,
      `DoanhThuVeGop,${rev.doanhThuVeGop}`,
      `TongHoanVe,${rev.tongHoanVe}`,
      `DoanhThuVeThuan,${rev.doanhThuVeThuan}`,
      `DoanhThuHangKyGui,${rev.doanhThuHangKyGui}`,
      `DoanhThuPhuThuPhat,${rev.doanhThuPhuThuPhat}`,
      `TongDoanhThuThuan,${rev.tongDoanhThuThuan}`,
      `KhoanDoiSoat,${rev.khoanDoiSoat.tongTienDoiSoat}`,
    ];
    return lines.join('\n');
  }
}
