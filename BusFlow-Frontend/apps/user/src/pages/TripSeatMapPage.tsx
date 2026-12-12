import React, { useEffect, useState } from 'react';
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
      setErrorMsg(err?.response?.data?.message || 'Không thể giữ chỗ');
    },
  });

  const toggleSeat = (maGhe: string) => {
    setSelectedSeats((prev) => (prev.includes(maGhe) ? prev.filter((id) => id !== maGhe) : [...prev, maGhe]));
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Sơ đồ ghế chuyến xe</h1>
      {errorMsg && <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div>}
      {holdResult && (
        <div className="p-4 rounded bg-amber-50 border border-amber-200 flex items-center justify-between">
          <div>
            <div className="font-semibold text-amber-900">Đang giữ chỗ thành công</div>
            <div className="text-sm text-amber-800">
              Thời gian còn lại: <span className="font-mono font-bold">{mm}:{ss}</span>
            </div>
          </div>
          <Button onClick={() => navigate(`/checkout/${holdResult.maDatVe}`)}>Tiếp tục thanh toán</Button>
        </div>
      )}

      <div className="grid grid-cols-4 gap-3 bg-white p-4 rounded-xl border">
        {(data?.seats ?? []).map((seat) => {
          const isDisabled = seat.trangThai !== 'TRONG';
          const isSelected = selectedSeats.includes(seat.maGhe);
          return (
            <button
              key={seat.maGhe}
              type="button"
              disabled={isDisabled}
              onClick={() => toggleSeat(seat.maGhe)}
              className={`p-3 rounded border text-sm font-medium ${
                isDisabled
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : isSelected
                    ? 'bg-blue-600 text-white border-blue-700'
                    : 'bg-white hover:bg-blue-50 text-slate-800'
              }`}
            >
              <div>{seat.soGhe}</div>
              <div className="text-xs opacity-80">{seat.giaVe.toLocaleString('vi-VN')} đ</div>
            </button>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Button onClick={() => holdMutation.mutate()} disabled={selectedSeats.length === 0 || holdMutation.isPending}>
          Giữ chỗ ({selectedSeats.length} ghế)
        </Button>
      </div>
    </div>
  );
}
