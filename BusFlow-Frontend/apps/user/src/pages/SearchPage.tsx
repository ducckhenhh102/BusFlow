import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient, Button, StatusBadge, formatVietnamDateTime } from '@busflow/ui';

interface RouteStop {
  maTram: string;
  thuTuDung: number;
  tram?: { maTram: string; tenTram: string; tinhThanh?: string };
}

interface RouteItem {
  maTuyen: string;
  maTuyenCode: string;
  benDi: string;
  benDen: string;
  tuyenTrams?: RouteStop[];
}

interface TripSearchItem {
  maChuyen: string;
  gioKhoiHanh: string;
  gioDenDuKien: string;
  giaVeTu: number;
  availableSeats: number;
  totalSeats: number;
  tuyen: { maTuyenCode: string; benDi: string; benDen: string };
  xe: { bienSo: string; loaiXe: string };
}

function formatDuration(startIso: string, endIso: string): string {
  const mins = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} giờ ${m > 0 ? `${m} phút` : ''}`.trim() : `${m} phút`;
}

function formatVehicleType(loaiXe: string): string {
  const map: Record<string, string> = {
    LIMOUSINE_16: 'Limousine 16 chỗ',
    LIMOUSINE_24: 'Limousine 24 Cabin',
    GIUONG_NAM_36: 'Giường nằm 36 chỗ',
    GHE_NGOI_45: 'Ghế ngồi 45 chỗ',
  };
  return map[loaiXe] || loaiXe.replace(/_/g, ' ');
}

export function SearchPage() {
  const [searchParams] = useSearchParams();
  const [fromStopId, setFromStopId] = useState(searchParams.get('fromStopId') || '');
  const [toStopId, setToStopId] = useState(searchParams.get('toStopId') || '');
  const [date, setDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [sort, setSort] = useState<'recommended' | 'price' | 'time'>('recommended');
  const [submitted, setSubmitted] = useState(false);

  const { data: routes = [] } = useQuery<RouteItem[]>({
    queryKey: ['public-routes'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/routes');
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const allStops = useMemo(() => {
    const map = new Map<string, { maTram: string; tenTram: string; tinhThanh?: string }>();
    for (const r of routes) {
      for (const ts of r.tuyenTrams ?? []) {
        const id = ts.tram?.maTram || ts.maTram;
        if (id && !map.has(id)) {
          map.set(id, {
            maTram: id,
            tenTram: ts.tram?.tenTram || id.slice(0, 8),
            tinhThanh: ts.tram?.tinhThanh,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [routes]);

  useEffect(() => {
    if (!fromStopId && !toStopId && routes.length > 0) {
      const firstRoute = routes[0];
      const sorted = [...(firstRoute.tuyenTrams ?? [])].sort((a, b) => a.thuTuDung - b.thuTuDung);
      if (sorted.length >= 2) {
        setFromStopId(sorted[0].tram?.maTram || sorted[0].maTram);
        setToStopId(sorted[sorted.length - 1].tram?.maTram || sorted[sorted.length - 1].maTram);
      }
    }
  }, [routes, fromStopId, toStopId]);

  const { data: trips = [], isFetching, refetch } = useQuery<TripSearchItem[]>({
    queryKey: ['trip-search', fromStopId, toStopId, date, sort],
    enabled: submitted && Boolean(fromStopId && toStopId && date),
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/trips/search', {
        params: { fromStopId, toStopId, date, sort },
      });
      return res.data;
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    refetch();
  };

  const handleSwap = () => {
    setFromStopId(toStopId);
    setToStopId(fromStopId);
  };

  const quickSelectRoute = (r: RouteItem) => {
    const sorted = [...(r.tuyenTrams ?? [])].sort((a, b) => a.thuTuDung - b.thuTuDung);
    if (sorted.length >= 2) {
      setFromStopId(sorted[0].tram?.maTram || sorted[0].maTram);
      setToStopId(sorted[sorted.length - 1].tram?.maTram || sorted[sorted.length - 1].maTram);
      setSubmitted(true);
    }
  };

  return (
    <div>
      {/* EDITORIAL LUXURY HERO */}
      <section className="relative bg-[#111318] text-white pt-14 pb-24 border-b border-[#B58A4A]/25">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(125deg, #0D0F14 0%, #171B24 55%, #1E212B 100%)',
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-8 h-px bg-[#B58A4A]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF6A]">
                BusFlow Signature Class
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.15] text-white">
              Hành trình thương gia trên mọi cung đường
            </h1>
            <p className="text-sm sm:text-base text-stone-300 mt-4 leading-relaxed max-w-xl">
              Lựa chọn vị trí ghế Limousine và giường nằm cao cấp theo từng chặng đường, lịch khởi hành chuẩn xác và dịch vụ đón trả tận tâm.
            </p>
          </div>

          {/* ARCHITECTURAL SEARCH BAR */}
          <form
            onSubmit={handleSearch}
            className="bg-white text-[#14171F] rounded-xl p-5 sm:p-6 shadow-2xl shadow-black/35 border border-[#E6E2D8]"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500 mb-2">
                  Điểm đi
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đi (UUID)"
                    className="w-full h-11 border border-[#E6E2D8] rounded-lg px-3 text-sm font-medium bg-[#FAF9F6] focus:bg-white focus:outline-none focus:border-[#B58A4A]"
                    value={fromStopId}
                    onChange={(e) => setFromStopId(e.target.value)}
                    required
                  >
                    <option value="">Chọn bến đón</option>
                    {allStops.map((s) => (
                      <option key={s.maTram} value={s.maTram}>
                        {s.tenTram}{s.tinhThanh ? ` (${s.tinhThanh})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label="Điểm đi (UUID)"
                    placeholder="Mã trạm đi (UUID)"
                    className="w-full h-11 border border-[#E6E2D8] rounded-lg px-3 text-sm"
                    value={fromStopId}
                    onChange={(e) => setFromStopId(e.target.value)}
                    required
                  />
                )}
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  title="Đổi chiều đi/đến"
                  className="h-11 w-11 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] hover:bg-stone-100 hover:border-[#B58A4A] text-stone-700 flex items-center justify-center text-base transition-colors"
                >
                  ⇄
                </button>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500 mb-2">
                  Điểm đến
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đến (UUID)"
                    className="w-full h-11 border border-[#E6E2D8] rounded-lg px-3 text-sm font-medium bg-[#FAF9F6] focus:bg-white focus:outline-none focus:border-[#B58A4A]"
                    value={toStopId}
                    onChange={(e) => setToStopId(e.target.value)}
                    required
                  >
                    <option value="">Chọn bến trả</option>
                    {allStops.map((s) => (
                      <option key={s.maTram} value={s.maTram}>
                        {s.tenTram}{s.tinhThanh ? ` (${s.tinhThanh})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label="Điểm đến (UUID)"
                    placeholder="Mã trạm đến (UUID)"
                    className="w-full h-11 border border-[#E6E2D8] rounded-lg px-3 text-sm"
                    value={toStopId}
                    onChange={(e) => setToStopId(e.target.value)}
                    required
                  />
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500 mb-2">
                  Ngày đi
                </label>
                <input
                  aria-label="Ngày đi"
                  type="date"
                  className="w-full h-11 border border-[#E6E2D8] rounded-lg px-3 text-sm font-medium bg-[#FAF9F6] focus:bg-white focus:outline-none focus:border-[#B58A4A]"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="md:col-span-3 flex gap-2">
                <select
                  aria-label="Sắp xếp"
                  className="h-11 min-w-[116px] border border-[#E6E2D8] rounded-lg px-3 text-xs font-medium bg-[#FAF9F6] text-stone-700"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as 'recommended' | 'price' | 'time')}
                >
                  <option value="recommended">Đề xuất</option>
                  <option value="price">Giá thấp nhất</option>
                  <option value="time">Giờ sớm nhất</option>
                </select>
                <Button type="submit" variant="accent" className="flex-1 h-11 text-sm whitespace-nowrap" disabled={isFetching}>
                  {isFetching ? 'Đang tìm...' : 'Tìm chuyến'}
                </Button>
              </div>
            </div>

            {routes.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-stone-100 flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mr-1">
                  Tuyến tiêu biểu
                </span>
                {routes.slice(0, 4).map((r) => (
                  <button
                    key={r.maTuyen}
                    type="button"
                    onClick={() => quickSelectRoute(r)}
                    className="text-xs font-medium px-3 py-1 rounded-md bg-[#FAF9F6] hover:bg-[#14171F] text-stone-700 hover:text-white border border-[#E6E2D8] hover:border-[#14171F] transition-colors"
                  >
                    {r.benDi} — {r.benDen}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* RESULTS & SERVICE HIGHLIGHTS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 space-y-6">
        {submitted && !isFetching && trips.length === 0 && (
          <div className="bg-white rounded-xl border border-[#E6E2D8] p-10 text-center">
            <h2 className="font-serif text-xl font-semibold text-[#14171F]">
              Chưa có chuyến khởi hành phù hợp ngày {date}
            </h2>
            <p className="text-sm text-stone-500 mt-2">
              Quý khách vui lòng chọn ngày khác hoặc tham khảo các tuyến tiêu biểu phía trên.
            </p>
          </div>
        )}

        {!submitted && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            {[
              {
                num: '01',
                title: 'Khoang hành khách riêng tư',
                desc: 'Ghế da cao cấp ngả sâu, rèm che riêng biệt, cổng sạc và Wi-Fi tốc độ cao trên mọi tuyến đường dài.',
              },
              {
                num: '02',
                title: 'Đúng vị trí, đúng lịch trình',
                desc: 'Sơ đồ ghế hai tầng hiển thị chính xác theo từng chặng đón-trả, đảm bảo cam kết khởi hành đúng giờ.',
              },
              {
                num: '03',
                title: 'Lên xe bằng vé điện tử QR',
                desc: 'Nhận vé điện tử và hóa đơn ngay sau khi hoàn tất đặt chỗ. Hỗ trợ đổi chuyến và hoàn tiền minh bạch.',
              },
            ].map((item) => (
              <div key={item.num} className="bg-white border border-[#E6E2D8] rounded-xl p-6">
                <div className="text-xs font-semibold tracking-[0.2em] text-[#B58A4A] mb-3">{item.num}</div>
                <h3 className="font-serif text-lg font-semibold text-[#14171F] mb-2">{item.title}</h3>
                <p className="text-sm text-stone-500 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        )}

        {trips.length > 0 && (
          <div className="flex items-center justify-between border-b border-[#E6E2D8] pb-3">
            <h2 className="font-serif text-xl font-semibold text-[#14171F]">
              Lịch khởi hành ({trips.length} chuyến)
            </h2>
          </div>
        )}

        <div className="space-y-4">
          {trips.map((t) => (
            <div
              key={t.maChuyen}
              className="bg-white rounded-xl border border-[#E6E2D8] p-6 hover:border-[#B58A4A] transition-colors"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-3.5 flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xs font-semibold uppercase tracking-widest text-[#9A7136]">
                      {t.tuyen.maTuyenCode}
                    </span>
                    <span className="text-stone-300">|</span>
                    <span className="font-semibold text-[#14171F]">
                      {t.tuyen.benDi} — {t.tuyen.benDen}
                    </span>
                    <StatusBadge label={formatVehicleType(t.xe.loaiXe)} tone="neutral" />
                    <span className="text-xs font-mono text-stone-500">{t.xe.bienSo}</span>
                  </div>

                  <div className="flex items-center gap-6 text-sm">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-stone-400">Khởi hành</div>
                      <div className="font-semibold text-[#14171F] tabular-nums mt-0.5">
                        {formatVietnamDateTime(t.gioKhoiHanh)}
                      </div>
                    </div>
                    <div className="flex-1 max-w-[180px] flex flex-col items-center">
                      <span className="text-[11px] text-stone-500">
                        {formatDuration(t.gioKhoiHanh, t.gioDenDuKien)}
                      </span>
                      <div className="w-full h-px bg-[#D4AF6A]/60 my-1.5" />
                      <span className="text-[10px] uppercase tracking-wider text-stone-400">Chạy thẳng</span>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-stone-400">Dự kiến đến</div>
                      <div className="font-medium text-stone-700 tabular-nums mt-0.5">
                        {formatVietnamDateTime(t.gioDenDuKien)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-stone-500">
                    <span className="text-emerald-900 font-medium">
                      Còn {t.availableSeats}/{t.totalSeats} ghế trống
                    </span>
                    <span>• Wi-Fi</span>
                    <span>• Cổng sạc USB</span>
                    <span>• Nước suối</span>
                  </div>
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-between gap-3 md:border-l md:border-[#E6E2D8] md:pl-6 min-w-[185px]">
                  <div className="text-left md:text-right">
                    <div className="text-[11px] uppercase tracking-widest text-stone-400">Giá vé từ</div>
                    <div className="font-serif text-2xl font-bold text-[#14171F] tabular-nums mt-0.5">
                      {t.giaVeTu.toLocaleString('vi-VN')} <span className="text-sm font-sans font-semibold text-[#9A7136]">VNĐ</span>
                    </div>
                  </div>
                  <Link
                    to={`/trips/${t.maChuyen}/seats?fromStopId=${encodeURIComponent(fromStopId)}&toStopId=${encodeURIComponent(toStopId)}`}
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#14171F] hover:bg-[#B58A4A] text-white text-sm font-medium tracking-wide transition-colors"
                  >
                    Chọn ghế
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
