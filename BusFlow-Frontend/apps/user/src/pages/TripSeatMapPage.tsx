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
      setErrorMsg(err?.response?.data?.message || 'Không thể giữ chỗ. Vui lòng đăng nhập hành khách trước khi chọn ghế.');
    },
  });

  const toggleSeat = (maGhe: string) => {
    setSelectedSeats((prev) => (prev.includes(maGhe) ? prev.filter((id) => id !== maGhe) : [...prev, maGhe]));
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6E2D8] pb-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9A7136] mb-1">
            Chọn vị trí
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#14171F]">Sơ đồ ghế chuyến xe</h1>
        </div>
        <div className="flex items-center gap-5 text-xs font-medium bg-white px-4 py-2.5 rounded-lg border border-[#E6E2D8]">
          <span className="inline-flex items-center gap-2 text-stone-700">
            <span className="w-3.5 h-3.5 rounded border border-stone-400 bg-white inline-block" /> Còn trống
          </span>
          <span className="inline-flex items-center gap-2 text-[#14171F]">
            <span className="w-3.5 h-3.5 rounded bg-[#14171F] border border-[#B58A4A] inline-block" /> Đang chọn
          </span>
          <span className="inline-flex items-center gap-2 text-stone-400">
            <span className="w-3.5 h-3.5 rounded bg-stone-200 inline-block" /> Đã đặt
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-sm font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {holdResult && (
        <div className="p-5 rounded-xl bg-[#FAF6EE] border border-[#D4AF6A]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-[#14171F] text-base">Đang giữ chỗ thành công</div>
            <div className="text-sm text-stone-600 mt-1">
              Thời gian còn lại:{' '}
              <span className="font-mono font-bold text-[#9A7136] bg-white px-2.5 py-0.5 rounded border border-[#E6E2D8]">
                {mm}:{ss}
              </span>
            </div>
          </div>
          <Button variant="accent" onClick={() => navigate(`/checkout/${holdResult.maDatVe}`)}>
            Tiếp tục thanh toán
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
          {floors.map(([floorNum, floorSeats]) => (
            <div key={floorNum} className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden">
              <div className="px-5 py-3.5 bg-[#14171F] text-white flex items-center justify-between border-b border-[#B58A4A]/30">
                <span className="font-semibold text-sm tracking-wide">Tầng {floorNum}</span>
                <span className="text-[11px] uppercase tracking-widest text-[#D4AF6A]">
                  {floorNum === 1 ? 'Tầng dưới' : 'Tầng trên'}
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
                      className={`p-3 rounded-lg border text-center transition-all duration-150 ${
                        isDisabled
                          ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#14171F] border-[#B58A4A] text-white'
                            : 'bg-[#FAF9F6] border-[#E6E2D8] hover:border-[#B58A4A] hover:bg-white text-[#14171F]'
                      }`}
                    >
                      <div className="font-semibold text-sm">{seat.soGhe}</div>
                      <div className={`text-[11px] mt-0.5 tabular-nums ${isSelected ? 'text-[#D4AF6A]' : 'text-stone-500'}`}>
                        {seat.giaVe.toLocaleString('vi-VN')} đ
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4 bg-white rounded-xl border border-[#E6E2D8] p-6 sticky top-24 space-y-5">
          <h2 className="font-serif text-lg font-semibold text-[#14171F] pb-3 border-b border-[#E6E2D8]">
            Chi tiết đặt chỗ
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-500">Vị trí ghế</span>
              <span className="font-semibold text-[#14171F]">
                {selectedSeatObjects.length > 0 ? selectedSeatObjects.map((s) => s.soGhe).join(', ') : 'Chưa chọn'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Số lượng</span>
              <span className="font-medium text-stone-800">{selectedSeats.length} ghế</span>
            </div>
            <div className="flex justify-between items-baseline pt-4 border-t border-[#E6E2D8]">
              <span className="font-medium text-stone-700">Tổng thanh toán</span>
              <span className="font-serif text-2xl font-bold text-[#14171F] tabular-nums">
                {totalSelectedFare.toLocaleString('vi-VN')} <span className="text-xs font-sans text-[#9A7136]">VNĐ</span>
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
        </aside>
      </div>
    </div>
  );
}
