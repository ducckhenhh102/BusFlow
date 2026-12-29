import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';
import { RouteFilterBar } from '../components/RouteFilterBar';

export function CounterBookingPage() {
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [maChuyen, setMaChuyen] = useState('');
  const [maTramLen, setMaTramLen] = useState('');
  const [maTramXuong, setMaTramXuong] = useState('');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [kenhBan, setKenhBan] = useState<'TAI_QUAY' | 'DAI_LY'>('TAI_QUAY');
  const [phuongThuc, setPhuongThuc] = useState<'TIEN_MAT' | 'CHUYEN_KHOAN'>('TIEN_MAT');
  const [hoTen, setHoTen] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [result, setResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const { data: schedules = [] } = useQuery<any[]>({
    queryKey: ['counter-schedules'],
    queryFn: async () => (await apiClient.get('/api/v1/schedules')).data,
  });

  const { data: routes = [] } = useQuery<any[]>({
    queryKey: ['counter-routes'],
    queryFn: async () => (await apiClient.get('/api/v1/routes')).data,
  });

  const bookableTrips = useMemo(
    () => schedules.filter((s) => s.trangThai === 'MO_BAN' || s.trangThai === 'SAN_SANG'),
    [schedules],
  );

  const routeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    bookableTrips.forEach((t) => {
      const code = t.tuyen?.maTuyenCode;
      if (code) map[code] = (map[code] ?? 0) + 1;
    });
    return map;
  }, [bookableTrips]);

  const routeCodes = useMemo(() => Object.keys(routeCounts).sort(), [routeCounts]);

  const filteredTrips = useMemo(
    () => (routeFilter === 'ALL' ? bookableTrips : bookableTrips.filter((t) => t.tuyen?.maTuyenCode === routeFilter)),
    [bookableTrips, routeFilter],
  );

  useEffect(() => {
    if (filteredTrips.length > 0 && !filteredTrips.some((t) => t.maChuyen === maChuyen)) {
      setMaChuyen(filteredTrips[0].maChuyen);
    }
  }, [filteredTrips, maChuyen]);

  const selectedTrip = useMemo(
    () => filteredTrips.find((t) => t.maChuyen === maChuyen) || null,
    [filteredTrips, maChuyen],
  );

  const routeStops = useMemo(() => {
    if (!selectedTrip) return [];
    const route = routes.find((r) => r.maTuyen === selectedTrip.maTuyen);
    return [...(route?.tuyenTrams ?? [])].sort((a, b) => a.thuTuDung - b.thuTuDung);
  }, [routes, selectedTrip]);

  useEffect(() => {
    if (routeStops.length >= 2) {
      setMaTramLen(routeStops[0].tram?.maTram || routeStops[0].maTram);
      setMaTramXuong(routeStops[routeStops.length - 1].tram?.maTram || routeStops[routeStops.length - 1].maTram);
      setSelectedSeats([]);
    }
  }, [maChuyen, routeStops.length]);

  const { data: seatMapData, isFetching: loadingSeats, refetch: refetchSeats } = useQuery<{ seats: any[] }>({
    queryKey: ['counter-seat-map', maChuyen, maTramLen, maTramXuong],
    enabled: Boolean(maChuyen && maTramLen && maTramXuong),
    queryFn: async () => {
      const res = await apiClient.get(`/api/v1/trips/${maChuyen}/seats`, {
        params: { fromStopId: maTramLen, toStopId: maTramXuong },
      });
      return res.data;
    },
  });

  const seats = seatMapData?.seats ?? [];
  const selectedSeatObjects = useMemo(
    () => seats.filter((s) => selectedSeats.includes(s.maGhe)),
    [seats, selectedSeats],
  );
  const estimatedTotal = selectedSeatObjects.reduce((sum, s) => sum + Number(s.giaVe || 0), 0);

  const toggleSeat = (maGhe: string) => {
    setSelectedSeats((prev) => (prev.includes(maGhe) ? prev.filter((id) => id !== maGhe) : [...prev, maGhe]));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/api/v1/bookings/counter', {
        maChuyen,
        maTramLen,
        maTramXuong,
        maGheList: selectedSeats,
        kenhBan,
        phuongThuc,
        khachHang: { hoTen: hoTen.trim(), soDienThoai: soDienThoai.trim() },
      });
      return res.data;
    },
    onSuccess: (data) => {
      setErrorMsg('');
      setResult(data);
      setSelectedSeats([]);
      refetchSeats();
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể xuất vé tại quầy'),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: TRIP, STOPS & SEAT PICKER */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">1. Chọn chuyến xe &amp; vị trí ghế</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chọn chuyến đang mở bán, điểm đón/trả và bấm chọn trực tiếp ghế trống trên sơ đồ.
          </p>
        </div>

        <div className="space-y-3">
          <RouteFilterBar
            routeCodes={routeCodes}
            selected={routeFilter}
            onSelect={setRouteFilter}
            counts={routeCounts}
            totalCount={bookableTrips.length}
          />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Chuyến xe đang mở bán</label>
            <select
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={maChuyen}
              onChange={(e) => setMaChuyen(e.target.value)}
            >
              {filteredTrips.length === 0 ? (
                <option value="">Chưa có chuyến nào mở bán</option>
              ) : (
                filteredTrips.map((t) => (
                  <option key={t.maChuyen} value={t.maChuyen}>
                    {t.tuyen?.maTuyenCode} ({t.tuyen?.benDi} → {t.tuyen?.benDen}) ·{' '}
                    {t.gioKhoiHanh ? formatVietnamDateTime(t.gioKhoiHanh) : ''} · {t.xe?.bienSo}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Trạm đón</label>
              <select
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={maTramLen}
                onChange={(e) => {
                  setMaTramLen(e.target.value);
                  setSelectedSeats([]);
                }}
              >
                {routeStops.map((s) => {
                  const id = s.tram?.maTram || s.maTram;
                  return (
                    <option key={id} value={id}>
                      {s.thuTuDung}. {s.tram?.tenTram || id}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Trạm trả</label>
              <select
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={maTramXuong}
                onChange={(e) => {
                  setMaTramXuong(e.target.value);
                  setSelectedSeats([]);
                }}
              >
                {routeStops.map((s) => {
                  const id = s.tram?.maTram || s.maTram;
                  return (
                    <option key={id} value={id}>
                      {s.thuTuDung}. {s.tram?.tenTram || id}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Visual Seat Picker */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Sơ đồ ghế {loadingSeats ? '(đang tải...)' : `(${seats.filter((s) => s.trangThai === 'TRONG').length}/${seats.length} trống)`}
            </span>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded border border-slate-300 bg-white inline-block" /> Trống
              </span>
              <span className="inline-flex items-center gap-1 text-sky-700">
                <span className="w-3 h-3 rounded bg-sky-600 inline-block" /> Đang chọn
              </span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <span className="w-3 h-3 rounded bg-slate-200 inline-block" /> Đã đặt
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-72 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
            {seats.map((seat) => {
              const disabled = seat.trangThai !== 'TRONG';
              const selected = selectedSeats.includes(seat.maGhe);
              return (
                <button
                  key={seat.maGhe}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleSeat(seat.maGhe)}
                  className={`py-2 px-1 rounded-xl border text-center transition-colors ${
                    disabled
                      ? 'bg-slate-200/70 border-slate-200 text-slate-400 cursor-not-allowed'
                      : selected
                        ? 'bg-sky-600 border-sky-700 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-sky-400 hover:bg-sky-50'
                  }`}
                >
                  <div className="text-xs font-bold">{seat.soGhe}</div>
                  <div className={`text-[10px] tabular-nums ${selected ? 'text-sky-100' : 'text-slate-400'}`}>
                    {Math.round(Number(seat.giaVe || 0) / 1000)}k
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT: CUSTOMER & CHECKOUT */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">2. Thông tin khách &amp; Xuất vé</h2>
          <p className="text-xs text-slate-500 mt-0.5">Xuất vé trực tiếp cho hành khách tại phòng vé hoặc đại lý.</p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Họ tên hành khách *</label>
            <input
              placeholder="Ví dụ: Nguyễn Văn Bình"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={hoTen}
              onChange={(e) => setHoTen(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Số điện thoại *</label>
            <input
              placeholder="09xxxxxxxx"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={soDienThoai}
              onChange={(e) => setSoDienThoai(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Kênh bán</label>
              <select
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={kenhBan}
                onChange={(e) => setKenhBan(e.target.value as 'TAI_QUAY' | 'DAI_LY')}
              >
                <option value="TAI_QUAY">Tại quầy</option>
                <option value="DAI_LY">Đại lý</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Thanh toán</label>
              <select
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={phuongThuc}
                onChange={(e) => setPhuongThuc(e.target.value as 'TIEN_MAT' | 'CHUYEN_KHOAN')}
              >
                <option value="TIEN_MAT">Tiền mặt</option>
                <option value="CHUYEN_KHOAN">Chuyển khoản</option>
              </select>
            </div>
          </div>
        </div>

        {/* Summary box */}
        <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-100 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Ghế đã chọn</span>
            <span className="font-bold text-slate-900">
              {selectedSeatObjects.length > 0 ? selectedSeatObjects.map((s) => s.soGhe).join(', ') : 'Chưa chọn'}
            </span>
          </div>
          <div className="flex justify-between items-baseline pt-2 border-t border-sky-200/60">
            <span className="font-semibold text-slate-700">Tổng tiền thu</span>
            <span className="text-xl font-extrabold text-sky-700 tabular-nums">
              {estimatedTotal.toLocaleString('vi-VN')} đ
            </span>
          </div>
        </div>

        <Button
          className="w-full py-2.5"
          onClick={() => mutation.mutate()}
          disabled={
            !maChuyen ||
            !maTramLen ||
            !maTramXuong ||
            selectedSeats.length === 0 ||
            !hoTen.trim() ||
            !soDienThoai.trim() ||
            mutation.isPending
          }
        >
          {mutation.isPending ? 'Đang xuất vé...' : `Xuất vé ngay (${selectedSeats.length} ghế)`}
        </Button>

        {result && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1 break-all">
            <div className="font-bold text-sm">Xuất vé thành công!</div>
            <div>
              Mã đơn: <strong className="font-mono">{result.maDatVe}</strong>
            </div>
            <div>
              Tổng tiền: <strong>{Number(result.tongTien).toLocaleString('vi-VN')} đ</strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
