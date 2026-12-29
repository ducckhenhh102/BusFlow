import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient, StatusBadge, formatVietnamDateTime } from '@busflow/ui';

interface RouteStop {
  maTram: string;
  thuTuDung: number;
  thoiGianDuKienPhut?: number;
  giaTichLuyTuDau?: string | number;
  tram?: { maTram: string; tenTram: string; tinhThanh?: string };
}

interface RouteItem {
  maTuyen: string;
  maTuyenCode: string;
  benDi: string;
  benDen: string;
  cuLy?: number;
  giaToiThieu?: string | number;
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

const BASE = import.meta.env.BASE_URL || '/';

const ROUTE_PHOTOS: Record<string, string> = {
  'HN-HP': `${BASE}images/route-haiphong.jpg`,
  'HN-SAPA': `${BASE}images/route-sapa.jpg`,
  'HN-VINH': `${BASE}images/route-vinh.jpg`,
};

function formatDuration(startIso: string, endIso: string): string {
  const mins = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} giờ ${m > 0 ? `${m} phút` : ''}`.trim() : `${m} phút`;
}

function formatTimeOnly(iso: string): string {
  const full = formatVietnamDateTime(iso);
  return full.split(' ')[0] || full;
}

function formatDateOnly(iso: string): string {
  const full = formatVietnamDateTime(iso);
  return full.split(' ')[1] || '';
}

function formatVehicleType(loaiXe: string): string {
  const map: Record<string, string> = {
    LIMOUSINE_16: 'Limousine 16 chỗ',
    LIMOUSINE_24: 'Limousine 24 Cabin',
    LIMOUSINE_29: 'Limousine 29 chỗ',
    GIUONG_NAM_36: 'Giường nằm 36 chỗ',
    GIUONG_NAM_45: 'Giường nằm 45 chỗ',
    GHE_NGOI_29: 'Ghế ngồi 29 chỗ',
    GHE_NGOI_45: 'Ghế ngồi 45 chỗ',
  };
  return map[loaiXe] || loaiXe.replace(/_/g, ' ');
}

function getRouteDurationLabel(r: RouteItem): string {
  const maxMin = (r.tuyenTrams ?? []).reduce((m, s) => Math.max(m, Number(s.thoiGianDuKienPhut || 0)), 0);
  if (maxMin > 0) {
    const h = Math.floor(maxMin / 60);
    const m = maxMin % 60;
    return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
  }
  return 'Chạy hằng ngày';
}

function getRouteMinPrice(r: RouteItem): number {
  const maxAccum = (r.tuyenTrams ?? []).reduce((m, s) => Math.max(m, Number(s.giaTichLuyTuDau || 0)), 0);
  if (maxAccum > 0) return maxAccum;
  return Number(r.giaToiThieu || 150000);
}

function offsetDateStr(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 3600 * 1000).toISOString().slice(0, 10);
}

export function SearchPage() {
  const [searchParams] = useSearchParams();
  const resultsRef = useRef<HTMLDivElement>(null);
  const [fromStopId, setFromStopId] = useState(searchParams.get('fromStopId') || '');
  const [toStopId, setToStopId] = useState(searchParams.get('toStopId') || '');
  const [date, setDate] = useState(() => searchParams.get('date') || offsetDateStr(1));
  const [sort, setSort] = useState<'recommended' | 'price' | 'time'>('recommended');
  const [submitted, setSubmitted] = useState(
    Boolean(searchParams.get('autoSearch') === '1' || (searchParams.get('fromStopId') && searchParams.get('toStopId'))),
  );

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
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  };

  const todayStr = offsetDateStr(0);
  const tomorrowStr = offsetDateStr(1);
  const dayAfterStr = offsetDateStr(2);
  const fallbackPhotos = [
    `${BASE}images/route-haiphong.jpg`,
    `${BASE}images/route-sapa.jpg`,
    `${BASE}images/route-vinh.jpg`,
  ];

  return (
    <div>
      {/* FULL-BLEED SCENIC HERO BANNER (Vexere / FUTA style) */}
      <section
        className="relative bg-sky-900 bg-cover bg-center pt-10 pb-28 sm:pt-14 sm:pb-32 overflow-hidden"
        style={{ backgroundImage: `url(${BASE}images/hero-vietnam.jpg)` }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(105deg, rgba(7, 46, 84, 0.85) 0%, rgba(0, 90, 176, 0.65) 55%, rgba(14, 116, 144, 0.42) 100%)',
          }}
        />
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-white">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[11px] sm:text-xs font-semibold text-sky-100">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" className="shrink-0">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Đặt vé trực tuyến · Giữ đúng ghế · Giá niêm yết
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight drop-shadow-xs">
              Tìm &amp; đặt vé xe khách liên tỉnh giá tốt mỗi ngày
            </h1>
            <p className="text-sm sm:text-base text-sky-100/90 leading-relaxed">
              Chọn bến đón, bến trả và ngày khởi hành để xem giờ chạy, loại xe và chọn vị trí ghế trực tiếp.
            </p>
          </div>
        </div>
      </section>

      {/* FLOATING OVERLAPPING BOOKING WIDGET */}
      <div className="relative z-20 -mt-20 max-w-6xl mx-auto px-4 sm:px-6">
        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl p-5 sm:p-6 shadow-xl shadow-slate-900/10 border border-slate-200/90"
        >
          {/* Top mode strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0064D2]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M8 6v6" />
                <path d="M15 6v6" />
                <path d="M2 12h19.6" />
                <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" />
                <circle cx="7" cy="18" r="2" />
                <circle cx="16" cy="18" r="2" />
              </svg>
              Xe khách liên tỉnh · Một chiều
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400 mr-1 hidden sm:inline">Chọn nhanh ngày:</span>
              {[
                { label: 'Hôm nay', val: todayStr },
                { label: 'Ngày mai', val: tomorrowStr },
                { label: 'Ngày kia', val: dayAfterStr },
              ].map((d) => (
                <button
                  key={d.val}
                  type="button"
                  onClick={() => setDate(d.val)}
                  className={`px-3 py-1 rounded-full font-semibold whitespace-nowrap transition-colors ${
                    date === d.val
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Unified Vexere/FUTA segmented search bar */}
          <div className="relative grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-300 bg-white overflow-visible">
            {/* Origin */}
            <div className="lg:col-span-4 px-4 py-3 border-b lg:border-b-0 lg:border-r border-slate-200 hover:bg-slate-50/80 transition-colors rounded-t-2xl lg:rounded-tr-none lg:rounded-l-2xl">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
                <span className="w-2.5 h-2.5 rounded-full border-[2.5px] border-[#0064D2] inline-block" />
                Nơi xuất phát
              </label>
              {allStops.length > 0 ? (
                <select
                  aria-label="Điểm đi (UUID)"
                  className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none cursor-pointer pr-4"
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
                  className="w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
                  value={fromStopId}
                  onChange={(e) => setFromStopId(e.target.value)}
                  required
                />
              )}
            </div>

            {/* Destination + Floating circular swap button */}
            <div className="relative lg:col-span-4 px-4 lg:pl-7 py-3 border-b lg:border-b-0 lg:border-r border-slate-200 hover:bg-slate-50/80 transition-colors">
              <button
                type="button"
                onClick={handleSwap}
                title="Đổi chiều đi/đến"
                aria-label="Đổi chiều đi/đến"
                className="hidden lg:flex items-center justify-center w-9 h-9 rounded-full bg-white border border-slate-300 shadow-sm text-[#0064D2] hover:bg-sky-50 hover:border-[#0064D2] hover:rotate-180 transition-all duration-300 absolute -left-[18px] top-1/2 -translate-y-1/2 z-10"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4" />
                  <path d="M17 8v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </button>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
                  Nơi đến
                </span>
                <button
                  type="button"
                  onClick={handleSwap}
                  className="lg:hidden text-[11px] font-semibold text-sky-600 hover:underline"
                >
                  ⇄ Đổi chiều
                </button>
              </label>
              {allStops.length > 0 ? (
                <select
                  aria-label="Điểm đến (UUID)"
                  className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none cursor-pointer"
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
                  className="w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
                  value={toStopId}
                  onChange={(e) => setToStopId(e.target.value)}
                  required
                />
              )}
            </div>

            {/* Departure Date */}
            <div className="lg:col-span-2 px-4 py-3 border-b lg:border-b-0 border-slate-200 hover:bg-slate-50/80 transition-colors">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-1">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0064D2" strokeWidth="2.2">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                Ngày đi
              </label>
              <input
                aria-label="Ngày đi"
                type="date"
                className="w-full bg-transparent text-sm font-bold text-slate-900 focus:outline-none cursor-pointer"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            {/* Orange High-Contrast CTA (Vexere / FUTA signature) */}
            <div className="lg:col-span-2 p-1.5 flex">
              <button
                type="submit"
                disabled={isFetching}
                className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-bold text-sm shadow-md shadow-orange-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-60"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                {isFetching ? 'Đang tìm...' : 'Tìm chuyến'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* SEARCH RESULTS */}
      <section ref={resultsRef} className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-5">
        {submitted && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {isFetching
                  ? 'Đang tìm chuyến xe phù hợp...'
                  : trips.length > 0
                    ? `Tìm thấy ${trips.length} chuyến khởi hành ngày ${date}`
                    : `Kết quả tìm kiếm ngày ${date}`}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-slate-500 mr-1">Sắp xếp:</span>
              {(
                [
                  { id: 'recommended', label: 'Đề xuất' },
                  { id: 'price', label: 'Giá thấp nhất' },
                  { id: 'time', label: 'Giờ sớm nhất' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSort(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    sort === opt.id
                      ? 'bg-[#0064D2] text-white border-[#0064D2] shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-sky-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {submitted && !isFetching && trips.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-[#0064D2] flex items-center justify-center mx-auto">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Chưa có chuyến xe mở bán trong ngày {date}
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Bạn có thể thử đổi sang ngày khác hoặc chọn nhanh một tuyến phổ biến ngay bên dưới.
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDate(todayStr)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-[#0064D2] hover:bg-sky-100"
              >
                Thử ngày hôm nay
              </button>
              <button
                type="button"
                onClick={() => setDate(tomorrowStr)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 text-[#0064D2] hover:bg-sky-100"
              >
                Thử ngày mai
              </button>
            </div>
          </div>
        )}

        {/* VEXERE-STYLE TRIP CARDS */}
        {trips.length > 0 && (
          <div className="space-y-4">
            {trips.map((t) => (
              <div
                key={t.maChuyen}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs hover:shadow-lg hover:border-sky-300 transition-all"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  {/* Left: Bus & Timeline */}
                  <div className="flex-1 space-y-4">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-[#0064D2] font-bold text-xs">
                        {t.tuyen.maTuyenCode}
                      </span>
                      <span className="font-bold text-slate-900 text-base">
                        BusFlow Express · {formatVehicleType(t.xe.loaiXe)}
                      </span>
                      <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        {t.xe.bienSo}
                      </span>
                    </div>

                    {/* Visual Timeline */}
                    <div className="flex items-center gap-5 sm:gap-8">
                      <div>
                        <div className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                          {formatTimeOnly(t.gioKhoiHanh)}
                        </div>
                        <div className="text-xs font-semibold text-slate-700 mt-1.5">{t.tuyen.benDi}</div>
                        <div className="text-[11px] text-slate-400">{formatDateOnly(t.gioKhoiHanh)}</div>
                      </div>

                      <div className="flex-1 max-w-[200px] flex flex-col items-center">
                        <span className="text-xs font-semibold text-slate-500">
                          {formatDuration(t.gioKhoiHanh, t.gioDenDuKien)}
                        </span>
                        <div className="w-full flex items-center my-1.5">
                          <span className="w-2.5 h-2.5 rounded-full border-2 border-[#0064D2] bg-white shrink-0" />
                          <div className="flex-1 border-t-2 border-dashed border-sky-200 mx-1" />
                          <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                        </div>
                        <span className="text-[11px] text-slate-400">Xe chạy thẳng</span>
                      </div>

                      <div>
                        <div className="text-2xl font-extrabold text-slate-700 tabular-nums leading-none">
                          {formatTimeOnly(t.gioDenDuKien)}
                        </div>
                        <div className="text-xs font-semibold text-slate-700 mt-1.5">{t.tuyen.benDen}</div>
                        <div className="text-[11px] text-slate-400">{formatDateOnly(t.gioDenDuKien)}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap pt-1 text-xs text-slate-500">
                      <StatusBadge
                        label={`Còn ${t.availableSeats}/${t.totalSeats} ghế trống`}
                        tone={t.availableSeats > 5 ? 'success' : 'warning'}
                      />
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70">Wi-Fi</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70">Sạc USB</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70">Điều hòa</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70">Nước suối</span>
                    </div>
                  </div>

                  {/* Right: Price & Orange CTA */}
                  <div className="flex md:flex-col items-center md:items-end justify-between gap-3 md:border-l md:border-slate-100 md:pl-6 min-w-[190px]">
                    <div className="text-left md:text-right">
                      <div className="text-xs text-slate-400 font-medium">Giá vé niêm yết</div>
                      <div className="text-2xl font-extrabold text-orange-600 tabular-nums mt-0.5">
                        {t.giaVeTu.toLocaleString('vi-VN')} <span className="text-sm font-bold">đ</span>
                      </div>
                    </div>
                    <Link
                      to={`/trips/${t.maChuyen}/seats?fromStopId=${encodeURIComponent(fromStopId)}&toStopId=${encodeURIComponent(toStopId)}`}
                      className="inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-sm shadow-orange-500/20 transition-colors"
                    >
                      Chọn ghế
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* POPULAR ROUTES WITH REAL DESTINATION PHOTOGRAPHY */}
      {routes.length > 0 && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Tuyến đường phổ biến
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Chọn nhanh một tuyến bên dưới để xem ngay lịch khởi hành và sơ đồ ghế trống.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {routes.slice(0, 6).map((r, idx) => {
              const sorted = [...(r.tuyenTrams ?? [])].sort((a, b) => a.thuTuDung - b.thuTuDung);
              const firstName = sorted[0]?.tram?.tenTram || r.benDi;
              const lastName = sorted[sorted.length - 1]?.tram?.tenTram || r.benDen;
              const photo = ROUTE_PHOTOS[r.maTuyenCode] || fallbackPhotos[idx % fallbackPhotos.length];
              const startPrice = getRouteMinPrice(r);
              const durLabel = getRouteDurationLabel(r);

              return (
                <button
                  key={r.maTuyen}
                  type="button"
                  onClick={() => quickSelectRoute(r)}
                  className="group text-left bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:border-sky-300 hover:-translate-y-1 transition-all duration-200 flex flex-col"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-sky-700">
                    <img
                      src={photo}
                      alt={`${r.benDi} đi ${r.benDen}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/15 to-transparent" />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#0064D2] text-[11px] font-bold shadow-xs">
                      {r.maTuyenCode}
                    </span>
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <div className="text-[11px] text-sky-100 font-medium">Xe chất lượng cao</div>
                      <div className="text-lg font-extrabold tracking-tight">
                        {r.benDi} → {r.benDen}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3 w-full">
                    <div>
                      <div className="text-xs font-medium text-slate-600 truncate">
                        {firstName} → {lastName}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                        <span>{r.cuLy ? `${r.cuLy} km` : 'Cao tốc'}</span>
                        <span>·</span>
                        <span>{durLabel}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between w-full">
                      <div>
                        <div className="text-[11px] text-slate-400">Chỉ từ</div>
                        <div className="text-lg font-extrabold text-orange-600 tabular-nums">
                          {startPrice.toLocaleString('vi-VN')} <span className="text-xs font-bold">đ</span>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-sky-50 group-hover:bg-[#0064D2] text-[#0064D2] group-hover:text-white text-xs font-bold transition-colors">
                        Xem chuyến →
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* OFFERS & TRAVEL ASSURANCE */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl p-6 bg-gradient-to-br from-sky-50 to-blue-50 border border-sky-200/70 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0064D2]">
              Đặt chỗ an toàn
            </span>
            <h3 className="text-base font-extrabold text-slate-900">Chọn đúng giường &amp; ghế 2 tầng</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sơ đồ ghế cập nhật theo thời gian thực, giữ chỗ chắc chắn trong 10 phút giúp bạn thoải mái thanh toán.
            </p>
          </div>
          <div className="rounded-2xl p-6 bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200/70 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-orange-700">
              Ưu đãi thành viên
            </span>
            <h3 className="text-base font-extrabold text-slate-900">Tích điểm đổi vé giảm tới 50%</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Tự động tích 1 điểm cho mỗi 100.000đ đặt vé và áp dụng quy đổi trực tiếp ngay tại bước thanh toán.
            </p>
          </div>
          <div className="rounded-2xl p-6 bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200/70 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Vé điện tử QR
            </span>
            <h3 className="text-base font-extrabold text-slate-900">Lên xe nhanh, đổi hủy dễ dàng</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Nhận mã QR ngay sau khi thanh toán, dễ dàng tra cứu vé, đổi giờ chạy hoặc hủy vé trực tuyến minh bạch.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
