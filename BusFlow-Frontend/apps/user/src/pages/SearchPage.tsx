import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';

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

export function SearchPage() {
  const [fromStopId, setFromStopId] = useState('');
  const [toStopId, setToStopId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sort, setSort] = useState<'recommended' | 'price' | 'time'>('recommended');
  const [submitted, setSubmitted] = useState(false);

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

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6">
      <div className="bg-white rounded-xl border p-4 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 mb-3">Tìm chuyến xe BusFlow</h1>
        <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            aria-label="Điểm đi (UUID)"
            placeholder="Mã trạm đi (UUID)"
            className="border rounded px-3 py-2 text-sm"
            value={fromStopId}
            onChange={(e) => setFromStopId(e.target.value)}
            required
          />
          <input
            aria-label="Điểm đến (UUID)"
            placeholder="Mã trạm đến (UUID)"
            className="border rounded px-3 py-2 text-sm"
            value={toStopId}
            onChange={(e) => setToStopId(e.target.value)}
            required
          />
          <input
            aria-label="Ngày đi"
            type="date"
            className="border rounded px-3 py-2 text-sm"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          <div className="flex gap-2">
            <select
              aria-label="Sắp xếp"
              className="border rounded px-2 py-2 text-sm flex-1"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'recommended' | 'price' | 'time')}
            >
              <option value="recommended">Đề xuất</option>
              <option value="price">Giá thấp nhất</option>
              <option value="time">Giờ chạy sớm</option>
            </select>
            <Button type="submit" disabled={isFetching}>
              Tìm chuyến
            </Button>
          </div>
        </form>
      </div>

      <div className="space-y-3">
        {trips.map((t) => (
          <div key={t.maChuyen} className="bg-white rounded-xl border p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-semibold text-slate-900">
                {t.tuyen.maTuyenCode}: {t.tuyen.benDi} → {t.tuyen.benDen}
              </div>
              <div className="text-sm text-slate-600">
                Khởi hành: {formatVietnamDateTime(t.gioKhoiHanh)} | Xe: {t.xe.bienSo} ({t.xe.loaiXe})
              </div>
              <div className="text-xs text-emerald-700 mt-1">
                Còn {t.availableSeats}/{t.totalSeats} chỗ trống
              </div>
            </div>
            <div className="text-right space-y-2">
              <div className="text-lg font-bold text-blue-700">{t.giaVeTu.toLocaleString('vi-VN')} đ</div>
              <Link
                to={`/trips/${t.maChuyen}/seats?fromStopId=${encodeURIComponent(fromStopId)}&toStopId=${encodeURIComponent(toStopId)}`}
                className="inline-block px-3 py-1.5 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
              >
                Chọn ghế
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
