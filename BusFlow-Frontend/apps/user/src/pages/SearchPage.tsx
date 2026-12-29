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
  return h > 0 ? `${h}g ${m > 0 ? `${m}p` : ''}`.trim() : `${m}p`;
}

function formatVehicleType(loaiXe: string): string {
  const map: Record<string, string> = {
    LIMOUSINE_16: 'Limousine 16 chỗ VIP',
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
      {/* HERO SEARCH BANNER */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 text-white pt-10 pb-20">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 80% 10%, #38bdf8 0%, transparent 45%), radial-gradient(circle at 15% 90%, #f97316 0%, transparent 45%)',
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-sky-200 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Đặt vé trực tuyến • Giữ chỗ real-time 10 phút
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Tìm chuyến xe <span className="text-orange-400">BusFlow</span> phù hợp nhất
            </h1>
            <p className="text-sm sm:text-base text-slate-300 mt-2">
              So sánh giờ chạy, loại xe giường nằm / Limousine và chọn đúng vị trí ghế trống theo thời gian thực.
            </p>
          </div>

          {/* FLOATING SEARCH CARD */}
          <form
            onSubmit={handleSearch}
            className="bg-white text-slate-900 rounded-2xl p-4 sm:p-5 shadow-2xl shadow-slate-950/30 border border-white/20"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Điểm đón
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đi (UUID)"
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    value={fromStopId}
                    onChange={(e) => setFromStopId(e.target.value)}
                    required
                  >
                    <option value="">Chọn bến / trạm đón</option>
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
                  className="h-11 w-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-600 hover:text-blue-700 flex items-center justify-center font-bold transition-colors"
                >
                  ⇄
                </button>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Điểm trả
                </label>
                {allStops.length > 0 ? (
                  <select
                    aria-label="Điểm đến (UUID)"
                    className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    value={toStopId}
                    onChange={(e) => setToStopId(e.target.value)}
                    required
                  >
                    <option value="">Chọn bến / trạm trả</option>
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
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Ngày khởi hành
                </label>
                <input
                  aria-label="Ngày đi"
                  type="date"
                  className="w-full h-11 border border-slate-200 rounded-xl px-3 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="md:col-span-3 flex gap-2">
                <select
                  aria-label="Sắp xếp"
                  className="h-11 min-w-[112px] border border-slate-200 rounded-xl px-3 text-xs font-semibold bg-slate-50/70 text-slate-700"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as 'recommended' | 'price' | 'time')}
                >
                  <option value="recommended">Đề xuất</option>
                  <option value="price">Giá thấp nhất</option>
                  <option value="time">Giờ chạy sớm</option>
                </select>
                <Button type="submit" variant="accent" className="flex-1 h-11 text-sm whitespace-nowrap" disabled={isFetching}>
                  {isFetching ? 'Đang tìm...' : 'Tìm chuyến'}
                </Button>
              </div>
            </div>

            {routes.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-slate-500">Tuyến phổ biến:</span>
                {routes.slice(0, 4).map((r) => (
                  <button
                    key={r.maTuyen}
                    type="button"
                    onClick={() => quickSelectRoute(r)}
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 transition-colors"
                  >
                    {r.maTuyenCode}: {r.benDi} → {r.benDen}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* RESULTS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-8 relative z-10 space-y-4">
        {submitted && !isFetching && trips.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-sm">
            <div className="text-3xl mb-2">🚌</div>
            <h2 className="text-base font-bold text-slate-900">Chưa tìm thấy chuyến xe phù hợp trong ngày {date}</h2>
            <p className="text-sm text-slate-500 mt-1">
              Thử đổi sang ngày khác hoặc chọn một trong các tuyến phổ biến phía trên.
            </p>
          </div>
        )}

        {trips.length > 0 && (
          <div className="flex items-center justify-between pt-2">
            <h2 className="text-base font-bold text-slate-900">
              Tìm thấy <span className="text-blue-600">{trips.length}</span> chuyến xe đang mở bán
            </h2>
          </div>
        )}

        <div className="space-y-4">
          {trips.map((t) => {
            const fillPct = t.totalSeats > 0 ? Math.round(((t.totalSeats - t.availableSeats) / t.totalSeats) * 100) : 0;
            return (
              <div
                key={t.maChuyen}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-3 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">
                        {t.tuyen.maTuyenCode}
                      </span>
                      <span className="font-bold text-slate-900">
                        {t.tuyen.benDi} → {t.tuyen.benDen}
                      </span>
                      <StatusBadge label={formatVehicleType(t.xe.loaiXe)} tone="neutral" />
                      <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {t.xe.bienSo}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-sm">
                      <div>
                        <div className="text-xs text-slate-400 font-medium">Khởi hành</div>
                        <div className="font-bold text-slate-900 tabular-nums">{formatVietnamDateTime(t.gioKhoiHanh)}</div>
                      </div>
                      <div className="flex-1 max-w-[160px] flex flex-col items-center">
                        <span className="text-[11px] font-semibold text-slate-400">
                          {formatDuration(t.gioKhoiHanh, t.gioDenDuKien)}
                        </span>
                        <div className="w-full h-px bg-gradient-to-r from-blue-300 via-blue-500 to-orange-400 my-1" />
                        <span className="text-[10px] text-slate-400">Chạy thẳng</span>
                      </div>
                      <div>
                        <div className="text-xs text-slate-400 font-medium">Dự kiến đến</div>
                        <div className="font-semibold text-slate-700 tabular-nums">{formatVietnamDateTime(t.gioDenDuKien)}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        ● Còn {t.availableSeats}/{t.totalSeats} chỗ trống
                      </span>
                      <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${fillPct}%` }} />
                      </div>
                      <span>Wi-Fi</span>
                      <span>• Sạc USB</span>
                      <span>• Nước suối</span>
                    </div>
                  </div>

                  <div className="flex md:flex-col items-center md:items-end justify-between gap-3 md:border-l md:border-slate-100 md:pl-6 min-w-[175px]">
                    <div className="text-left md:text-right">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">Giá từ</div>
                      <div className="text-2xl font-extrabold text-blue-700 tabular-nums">
                        {t.giaVeTu.toLocaleString('vi-VN')} <span className="text-sm font-bold">đ</span>
                      </div>
                    </div>
                    <Link
                      to={`/trips/${t.maChuyen}/seats?fromStopId=${encodeURIComponent(fromStopId)}&toStopId=${encodeURIComponent(toStopId)}`}
                      className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-sm font-bold shadow-sm shadow-orange-500/25 transition-all"
                    >
                      Chọn ghế →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
