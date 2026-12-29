import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TrangThaiChuyenXe, TrangThaiKhaiThac } from '@prisma/client';
import { PrismaReadService, PrismaService } from '../../config/db';
import { RedisService } from '../../config/redis';
import { AuditService } from '../rbac/audit.service';
import { CreateRouteDto, CreateStopDto, ReplaceRouteStopsDto, UpdateRouteDto, UpdateStopDto } from './routes.dto';

const CACHE_ACTIVE_ROUTES = 'cache:routes:active';

@Injectable()
export class RoutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prismaRead: PrismaReadService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async listStops() {
    return this.prismaRead.tramDung.findMany({ orderBy: { tenTram: 'asc' } });
  }

  async createStop(dto: CreateStopDto, actorId: string) {
    const stop = await this.prisma.tramDung.create({ data: dto });
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_STOP',
      doiTuong: 'TramDung',
      maDoiTuong: stop.maTram,
      duLieuMoi: stop,
    });
    return stop;
  }

  async updateStop(maTram: string, dto: UpdateStopDto, actorId: string) {
    const existing = await this.prisma.tramDung.findUnique({ where: { maTram } });
    if (!existing) throw new NotFoundException('Không tìm thấy trạm dừng');

    if (dto.trangThai === TrangThaiKhaiThac.NGUNG_KHAI_THAC) {
      const activeTripCount = await this.prisma.chuyenXe.count({
        where: {
          trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DANG_CHAY] },
          tuyen: { tuyenTrams: { some: { maTram } } },
        },
      });
      if (activeTripCount > 0) {
        throw new ConflictException({
          code: 'STOP_IN_USE',
          message: 'Không thể ngừng khai thác trạm đang có chuyến xe hoạt động',
        });
      }
    }

    const updated = await this.prisma.tramDung.update({ where: { maTram }, data: dto });
    await this.redis.getClient().del(CACHE_ACTIVE_ROUTES);
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_STOP',
      doiTuong: 'TramDung',
      maDoiTuong: maTram,
      duLieuCu: existing,
      duLieuMoi: updated,
    });
    return updated;
  }

  async listActiveRoutes() {
    const cached = await this.redis.getClient().get(CACHE_ACTIVE_ROUTES);
    if (cached) {
      return JSON.parse(cached);
    }
    const routes = await this.prismaRead.tuyenDuong.findMany({
      where: { trangThai: TrangThaiKhaiThac.HOAT_DONG },
      include: {
        tuyenTrams: {
          orderBy: { thuTuDung: 'asc' },
          include: { tram: true },
        },
      },
      orderBy: { maTuyenCode: 'asc' },
    });
    await this.redis.getClient().set(CACHE_ACTIVE_ROUTES, JSON.stringify(routes), 'EX', 300);
    return routes;
  }

  async getRouteStops(maTuyen: string) {
    const route = await this.prismaRead.tuyenDuong.findUnique({ where: { maTuyen } });
    if (!route) throw new NotFoundException('Không tìm thấy tuyến đường');
    return this.prismaRead.tuyenTram.findMany({
      where: { maTuyen },
      orderBy: { thuTuDung: 'asc' },
      include: { tram: true },
    });
  }

  async createRoute(dto: CreateRouteDto, actorId: string) {
    if (dto.giaToiDa < dto.giaToiThieu) {
      throw new BadRequestException('giaToiDa phải lớn hơn hoặc bằng giaToiThieu');
    }
    const route = await this.prisma.tuyenDuong.create({ data: dto });
    await this.redis.getClient().del(CACHE_ACTIVE_ROUTES);
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'CREATE_ROUTE',
      doiTuong: 'TuyenDuong',
      maDoiTuong: route.maTuyen,
      duLieuMoi: route,
    });
    return route;
  }

  async updateRoute(maTuyen: string, dto: UpdateRouteDto, actorId: string) {
    const existing = await this.prisma.tuyenDuong.findUnique({ where: { maTuyen } });
    if (!existing) throw new NotFoundException('Không tìm thấy tuyến đường');

    const minFare = dto.giaToiThieu ?? Number(existing.giaToiThieu);
    const maxFare = dto.giaToiDa ?? Number(existing.giaToiDa);
    if (maxFare < minFare) {
      throw new BadRequestException('giaToiDa phải lớn hơn hoặc bằng giaToiThieu');
    }

    if (dto.trangThai === TrangThaiKhaiThac.NGUNG_KHAI_THAC) {
      const activeTrips = await this.prisma.chuyenXe.count({
        where: {
          maTuyen,
          trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DANG_CHAY] },
        },
      });
      if (activeTrips > 0) {
        throw new ConflictException({
          code: 'ROUTE_HAS_ACTIVE_TRIPS',
          message: 'Không thể ngừng khai thác tuyến đang có chuyến mở bán hoặc đang chạy',
        });
      }
    }

    const updated = await this.prisma.tuyenDuong.update({ where: { maTuyen }, data: dto });
    await this.redis.getClient().del(CACHE_ACTIVE_ROUTES);
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'UPDATE_ROUTE',
      doiTuong: 'TuyenDuong',
      maDoiTuong: maTuyen,
      duLieuCu: existing,
      duLieuMoi: updated,
    });
    return updated;
  }

  async replaceRouteStops(maTuyen: string, dto: ReplaceRouteStopsDto, actorId: string) {
    const route = await this.prisma.tuyenDuong.findUnique({ where: { maTuyen } });
    if (!route) throw new NotFoundException('Không tìm thấy tuyến đường');

    // Legacy routes may be in service. Allow filling missing distances only,
    // never editing the itinerary or a distance already used by a report.
    const existingStops = await this.prisma.tuyenTram.findMany({where: {maTuyen}, orderBy: {thuTuDung:'asc'}});
    const stops = [...dto.stops].sort((a,b)=>a.thuTuDung-b.thuTuDung);
    if (existingStops.length === stops.length && stops.every((item,i)=>{
      const old = existingStops[i];
      return item.maTram === old.maTram && item.thuTuDung === old.thuTuDung &&
        item.thoiGianDuKienPhut === old.thoiGianDuKienPhut && item.giaTichLuyTuDau === Number(old.giaTichLuyTuDau) &&
        item.kmTichLuy != null && (old.kmTichLuy == null || old.kmTichLuy === item.kmTichLuy);
    })) {
      if (stops[0].kmTichLuy !== 0 || stops[stops.length-1].kmTichLuy !== route.cuLy ||
          stops.some((s,i)=>i>0 && s.kmTichLuy! <= stops[i-1].kmTichLuy!)) {
        throw new BadRequestException('Cự ly phải tăng từ 0 đến đúng chiều dài tuyến');
      }
      const result = await this.prisma.$transaction(existingStops.map((stop,i) =>
        this.prisma.tuyenTram.update({
          where: {maTuyenTram: stop.maTuyenTram, kmTichLuy: stop.kmTichLuy},
          data: {kmTichLuy: stops[i].kmTichLuy}, include: {tram:true},
        })));
      await this.redis.getClient().del(CACHE_ACTIVE_ROUTES);
      await this.audit.record({maNguoiDung:actorId, hanhDong:'FILL_ROUTE_KM',doiTuong:'TuyenDuong',maDoiTuong:maTuyen,duLieuMoi:stops});
      return result;
    }
    const activeTrips = await this.prisma.chuyenXe.count({
      where: {
        maTuyen,
        trangThai: { in: [TrangThaiChuyenXe.MO_BAN, TrangThaiChuyenXe.SAN_SANG, TrangThaiChuyenXe.DANG_CHAY] },
      },
    });
    const activeBookingDetails = await this.prisma.chiTietDatVe.count({
      where: {
        chuyen: { maTuyen },
        trangThai: { in: ['CHO_THANH_TOAN', 'DA_THANH_TOAN', 'DA_LEN_XE'] },
      },
    });
    if (activeTrips > 0 || activeBookingDetails > 0) {
      throw new ConflictException({
        code: 'ROUTE_STOPS_LOCKED',
        message: 'Không thể thay đổi danh sách trạm dừng khi tuyến đang có chuyến hoạt động hoặc vé hiệu lực',
      });
    }

    const sorted = [...dto.stops].sort((a, b) => a.thuTuDung - b.thuTuDung);
    if (sorted.some(s => s.kmTichLuy != null)) {
      if (sorted[0].kmTichLuy !== 0 || sorted[sorted.length-1].kmTichLuy !== route.cuLy ||
          sorted.some((s,i) => s.kmTichLuy == null || (i > 0 && s.kmTichLuy <= sorted[i-1].kmTichLuy!))) {
        throw new BadRequestException('Km tích lũy phải tăng từ 0 đến đúng cự ly tuyến');
      }
    }
    if (new Set(sorted.map(s => s.maTram)).size !== sorted.length) {
      throw new BadRequestException('Trạm dừng không được trùng');
    }
    const stopIds = sorted.map((s) => s.maTram);
    const validStops = await this.prisma.tramDung.findMany({
      where: { maTram: { in: stopIds }, trangThai: TrangThaiKhaiThac.HOAT_DONG },
      select: { maTram: true },
    });
    if (validStops.length !== new Set(stopIds).size) {
      throw new BadRequestException('Danh sách có trạm dừng không tồn tại hoặc đã ngừng khai thác');
    }
    const seenStops = new Set<string>();
    for (let i = 0; i < sorted.length; i++) {
      const cur = sorted[i];
      if (cur.thuTuDung !== i + 1) {
        throw new BadRequestException('thuTuDung phải tăng dần liên tục từ 1');
      }
      if (seenStops.has(cur.maTram)) {
        throw new BadRequestException('Trạm dừng không được lặp lại trên cùng một tuyến');
      }
      seenStops.add(cur.maTram);
      if (i === 0) {
        if (cur.thoiGianDuKienPhut !== 0 || cur.giaTichLuyTuDau !== 0) {
          throw new BadRequestException('Trạm xuất phát phải có thời gian và giá tích lũy bằng 0');
        }
      } else {
        const prev = sorted[i - 1];
        if (cur.thoiGianDuKienPhut < prev.thoiGianDuKienPhut) {
          throw new BadRequestException('thoiGianDuKienPhut phải tăng dần theo thứ tự dừng');
        }
        if (cur.giaTichLuyTuDau < prev.giaTichLuyTuDau) {
          throw new BadRequestException('giaTichLuyTuDau phải không giảm theo thứ tự dừng');
        }
      }
    }
    if (sorted[sorted.length - 1].giaTichLuyTuDau <= 0) {
      throw new BadRequestException('Giá tích lũy trạm cuối phải lớn hơn 0');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.tuyenTram.deleteMany({ where: { maTuyen } });
      await tx.tuyenTram.createMany({
        data: sorted.map((s) => ({
          maTuyen,
          maTram: s.maTram,
          thuTuDung: s.thuTuDung,
          thoiGianDuKienPhut: s.thoiGianDuKienPhut,
          kmTichLuy: s.kmTichLuy,
          giaTichLuyTuDau: s.giaTichLuyTuDau,
        })),
      });
      return tx.tuyenTram.findMany({
        where: { maTuyen },
        orderBy: { thuTuDung: 'asc' },
        include: { tram: true },
      });
    });

    await this.redis.getClient().del(CACHE_ACTIVE_ROUTES);
    await this.audit.record({
      maNguoiDung: actorId,
      hanhDong: 'REPLACE_ROUTE_STOPS',
      doiTuong: 'TuyenDuong',
      maDoiTuong: maTuyen,
      duLieuMoi: result,
    });
    return result;
  }
}
