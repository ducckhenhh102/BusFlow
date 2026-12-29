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
      {/* SOFT LIGHT SKY HERO */}
      <section className="bg-gradient-to-b from-sky-50 via-[#F2F8FD] to-[#F6F8FB] pt-10 pb-12 border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-7">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900">
              Tìm chuyến xe phù hợp cho hành trình của bạn
            </h1>
            <p className="text-sm sm:text-base text-slate-500 mt-2">
              Chọn điểm đón, điểm trả và ngày khởi hành để xem giờ chạy, giá vé và vị trí ghế còn trống.
            </p>
          </div>

          <form
            onSubmit={handleSearch}
            className="bg-white rounded-2xl p-5 sm:p-6 shadow-md shadow-slate-200/60 border border-slate-200/80"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Điểm đi
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đi (UUID)"
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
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
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm"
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
                  className="h-11 w-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-slate-600 hover:text-sky-700 flex items-center justify-center text-base transition-colors"
                >
                  ⇄
                </button>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Điểm đến
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đến (UUID)"
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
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
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm"
                    value={toStopId}
                    onChange={(e) => setToStopId(e.target.value)}
                    required
                  />
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Ngày đi
                </label>
                <input
                  aria-label="Ngày đi"
                  type="date"
                  className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="md:col-span-3 flex gap-2">
                <select
                  aria-label="Sắp xếp"
                  className="h-11 min-w-[116px] border border-slate-200 rounded-xl px-3 text-xs font-medium bg-slate-50/70 text-slate-700"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as 'recommended' | 'price' | 'time')}
                >
                  <option value="recommended">Đề xuất</option>
                  <option value="price">Giá thấp nhất</option>
                  <option value="time">Giờ sớm nhất</option>
                </select>
                <Button type="submit" variant="primary" className="flex-1 h-11 text-sm whitespace-nowrap" disabled={isFetching}>
                  {isFetching ? 'Đang tìm...' : 'Tìm chuyến'}
                </Button>
              </div>
            </div>

            {routes.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-slate-400 mr-1">Gợi ý nhanh:</span>
                {routes.slice(0, 4).map((r) => (
                  <button
                    key={r.maTuyen}
                    type="button"
                    onClick={() => quickSelectRoute(r)}
                    className="text-xs font-medium px-3 py-1.5 rounded-full bg-sky-50/80 hover:bg-sky-100 text-sky-800 border border-sky-200/60 transition-colors"
                  >
                    {r.benDi} → {r.benDen}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* RESULTS & HIGHLIGHTS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {submitted && !isFetching && trips.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
            <h2 className="text-lg font-semibold text-slate-800">
              Chưa có chuyến xe nào trong ngày {date}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              Bạn hãy thử chọn ngày khác hoặc bấm vào một tuyến gợi ý phía trên.
            </p>
          </div>
        )}

        {!submitted && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                tag: '01',
                title: 'Chọn đúng vị trí ghế',
                desc: 'Xem sơ đồ tầng trên và tầng dưới trực quan, giữ chỗ an toàn 10 phút trong lúc thanh toán.',
              },
              {
                tag: '02',
                title: 'Xe sạch đẹp, tiện nghi',
                desc: 'Đầy đủ điều hòa, Wi-Fi, cổng sạc USB và nước suối miễn phí trên mọi chuyến xe liên tỉnh.',
              },
              {
                tag: '03',
                title: 'Vé điện tử & đổi trả linh hoạt',
                desc: 'Xuất vé QR ngay sau thanh toán, dễ dàng tra cứu vé, đổi giờ hoặc hủy vé trực tuyến.',
              },
            ].map((item) => (
              <div key={item.tag} className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 text-xs font-bold flex items-center justify-center mb-3.5">
                  {item.tag}
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1.5">{item.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        )}

        {trips.length > 0 && (
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Tìm thấy <span className="text-sky-600">{trips.length}</span> chuyến khởi hành
            </h2>
          </div>
        )}

        <div className="space-y-4">
          {trips.map((t) => (
            <div
              key={t.maChuyen}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md hover:border-sky-300 transition-all"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="space-y-3 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 font-semibold text-xs">
                      {t.tuyen.maTuyenCode}
                    </span>
                    <span className="font-bold text-slate-900">
                      {t.tuyen.benDi} → {t.tuyen.benDen}
                    </span>
                    <StatusBadge label={formatVehicleType(t.xe.loaiXe)} tone="neutral" />
                    <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                      {t.xe.bienSo}
                    </span>
                  </div>

                  <div className="flex items-center gap-6 text-sm">
                    <div>
                      <div className="text-xs text-slate-400">Khởi hành</div>
                      <div className="font-semibold text-slate-900 tabular-nums mt-0.5">
                        {formatVietnamDateTime(t.gioKhoiHanh)}
                      </div>
                    </div>
                    <div className="flex-1 max-w-[170px] flex flex-col items-center">
                      <span className="text-xs text-slate-500">
                        {formatDuration(t.gioKhoiHanh, t.gioDenDuKien)}
                      </span>
                      <div className="w-full h-0.5 bg-sky-200 rounded-full my-1.5" />
                      <span className="text-[11px] text-slate-400">Chạy thẳng</span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Dự kiến đến</div>
                      <div className="font-medium text-slate-700 tabular-nums mt-0.5">
                        {formatVietnamDateTime(t.gioDenDuKien)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="text-emerald-700 font-semibold">
                      Còn {t.availableSeats}/{t.totalSeats} ghế trống
                    </span>
                    <span>· Wi-Fi</span>
                    <span>· Sạc USB</span>
                    <span>· Nước suối</span>
                  </div>
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-between gap-3 md:border-l md:border-slate-100 md:pl-6 min-w-[180px]">
                  <div className="text-left md:text-right">
                    <div className="text-xs text-slate-400">Giá vé từ</div>
                    <div className="text-2xl font-bold text-sky-700 tabular-nums">
                      {t.giaVeTu.toLocaleString('vi-VN')} <span className="text-sm font-semibold">đ</span>
                    </div>
                  </div>
                  <Link
                    to={`/trips/${t.maChuyen}/seats?fromStopId=${encodeURIComponent(fromStopId)}&toStopId=${encodeURIComponent(toStopId)}`}
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/15 transition-colors"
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
