import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiClient, Button } from '@busflow/ui';

export interface SeatItem {
  maGhe: string;
  soGhe: string;
  loaiGhe: string;
  tang: number;
  trangThai: 'TRONG' | 'DANG_GIU' | 'DA_BAN';
  giaVe: number;
}

export function TripSeatMapPage() {
  const { maChuyen = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fromStopId = searchParams.get('fromStopId') || '';
  const toStopId = searchParams.get('toStopId') || '';

  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [holdResult, setHoldResult] = useState<{
    maDatVe: string;
    thoiHanThanhToan: string;
    tongTien: number;
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState('');

  const { data } = useQuery<{ seats: SeatItem[] }>({
    queryKey: ['seat-map', maChuyen, fromStopId, toStopId],
    enabled: Boolean(maChuyen && fromStopId && toStopId),
    queryFn: async () => {
      const res = await apiClient.get(`/api/v1/trips/${maChuyen}/seats`, {
        params: { fromStopId, toStopId },
      });
      return res.data;
    },
  });

  const seats = data?.seats ?? [];
  const floors = useMemo(() => {
    const map = new Map<number, SeatItem[]>();
    for (const s of seats) {
      const floor = s.tang || 1;
      if (!map.has(floor)) map.set(floor, []);
      map.get(floor)!.push(s);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [seats]);

  const selectedSeatObjects = useMemo(
    () => seats.filter((s) => selectedSeats.includes(s.maGhe)),
    [seats, selectedSeats],
  );
  const totalSelectedFare = selectedSeatObjects.reduce((sum, s) => sum + Number(s.giaVe || 0), 0);

  useEffect(() => {
    if (!holdResult) return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(holdResult.thoiHanThanhToan).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [holdResult]);

  const holdMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/api/v1/bookings/hold', {
        maChuyen,
        maTramLen: fromStopId,
        maTramXuong: toStopId,
        maGheList: selectedSeats,
      });
      return res.data;
    },
    onSuccess: (res) => {
      setErrorMsg('');
      setHoldResult(res);
    },
    onError: (err: any) => {
      setErrorMsg(err?.response?.data?.message || 'Không thể giữ chỗ (vui lòng đăng nhập hành khách trước khi giữ chỗ)');
    },
  });

  const toggleSeat = (maGhe: string) => {
    setSelectedSeats((prev) => (prev.includes(maGhe) ? prev.filter((id) => id !== maGhe) : [...prev, maGhe]));
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Sơ đồ ghế chuyến xe</h1>
          <p className="text-sm text-slate-500">Chọn vị trí ghế mong muốn — hệ thống khóa chỗ real-time chống trùng ghế.</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold bg-white px-4 py-2.5 rounded-xl border border-slate-200/80">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-3.5 h-3.5 rounded border-2 border-slate-300 bg-white inline-block" /> Còn trống
          </span>
          <span className="inline-flex items-center gap-1.5 text-blue-700">
            <span className="w-3.5 h-3.5 rounded bg-blue-600 inline-block" /> Đang chọn
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="w-3.5 h-3.5 rounded bg-slate-200 inline-block" /> Đã đặt / Giữ
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {holdResult && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="font-bold text-amber-950 text-base">Đang giữ chỗ thành công</div>
            <div className="text-sm text-amber-800 mt-0.5">
              Thời gian còn lại:{' '}
              <span className="font-mono font-extrabold text-orange-700 bg-white px-2 py-0.5 rounded-lg border border-amber-200">
                {mm}:{ss}
              </span>
            </div>
          </div>
          <Button variant="accent" onClick={() => navigate(`/checkout/${holdResult.maDatVe}`)}>
            Tiếp tục thanh toán →
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
          {floors.map(([floorNum, floorSeats]) => (
            <div key={floorNum} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <span className="font-bold text-sm">Tầng {floorNum}</span>
                <span className="text-[11px] font-semibold text-slate-300 bg-white/10 px-2.5 py-0.5 rounded-full">
                  {floorNum === 1 ? 'Khoang lái • Tầng dưới' : 'Tầng trên'}
                </span>
              </div>
              <div className="p-5 grid grid-cols-3 sm:grid-cols-4 gap-3">
                {floorSeats.map((seat) => {
                  const isDisabled = seat.trangThai !== 'TRONG';
                  const isSelected = selectedSeats.includes(seat.maGhe);
                  return (
                    <button
                      key={seat.maGhe}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => toggleSeat(seat.maGhe)}
                      className={`p-3 rounded-xl border-2 text-center transition-all duration-150 ${
                        isDisabled
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                          : isSelected
                            ? 'bg-blue-600 border-blue-700 text-white shadow-md shadow-blue-600/25 -translate-y-0.5'
                            : 'bg-white border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 text-slate-800'
                      }`}
                    >
                      <div className="font-extrabold text-sm">{seat.soGhe}</div>
                      <div className={`text-[11px] mt-0.5 tabular-nums ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                        {seat.giaVe.toLocaleString('vi-VN')} đ
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* STICKY SUMMARY SIDEBAR */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm sticky top-24 space-y-4">
          <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-100">Thông tin đặt chỗ</h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Ghế đã chọn</span>
              <span className="font-bold text-slate-900">
                {selectedSeatObjects.length > 0 ? selectedSeatObjects.map((s) => s.soGhe).join(', ') : 'Chưa chọn'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Số lượng</span>
              <span className="font-semibold text-slate-800">{selectedSeats.length} ghế</span>
            </div>
            <div className="flex justify-between items-baseline pt-3 border-t border-slate-100">
              <span className="font-semibold text-slate-700">Tổng tạm tính</span>
              <span className="text-xl font-extrabold text-blue-700 tabular-nums">
                {totalSelectedFare.toLocaleString('vi-VN')} đ
              </span>
            </div>
          </div>

          <Button
            variant="accent"
            className="w-full py-3"
            onClick={() => holdMutation.mutate()}
            disabled={selectedSeats.length === 0 || holdMutation.isPending}
          >
            Giữ chỗ ({selectedSeats.length} ghế)
          </Button>
          <p className="text-[11px] text-slate-400 text-center">
            Ghế sẽ được giữ an toàn trong 10 phút để bạn hoàn tất thanh toán.
          </p>
        </aside>
      </div>
    </div>
  );
}
