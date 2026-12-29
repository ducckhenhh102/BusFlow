import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';
import { RouteFilterBar } from '../components/RouteFilterBar';

export function CargoPage() {
  const qc = useQueryClient();
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [form, setForm] = useState({
    maChuyen: '',
    nguoiGui: '',
    sdtNguoiGui: '',
    nguoiNhan: '',
    sdtNguoiNhan: '',
    khoiLuong: 5,
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [suggestedTrips, setSuggestedTrips] = useState<any[]>([]);

  const { data: items = [] } = useQuery<any[]>({
    queryKey: ['cargo-list'],
    queryFn: async () => (await apiClient.get('/api/v1/cargo')).data,
  });

  const { data: schedules = [] } = useQuery<any[]>({
    queryKey: ['cargo-schedules'],
    queryFn: async () => (await apiClient.get('/api/v1/schedules')).data,
  });

  const routeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    schedules.forEach((t) => {
      const code = t.tuyen?.maTuyenCode;
      if (code) map[code] = (map[code] ?? 0) + 1;
    });
    return map;
  }, [schedules]);

  const routeCodes = useMemo(() => Object.keys(routeCounts).sort(), [routeCounts]);

  const filteredSchedules = useMemo(
    () => (routeFilter === 'ALL' ? schedules : schedules.filter((t) => t.tuyen?.maTuyenCode === routeFilter)),
    [schedules, routeFilter],
  );

  useEffect(() => {
    if (filteredSchedules.length > 0 && !filteredSchedules.some((t) => t.maChuyen === form.maChuyen)) {
      setForm((prev) => ({ ...prev, maChuyen: filteredSchedules[0].maChuyen }));
    }
  }, [filteredSchedules, form.maChuyen]);

  const createMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/api/v1/cargo', form)).data,
    onSuccess: () => {
      setErrorMsg('');
      setSuggestedTrips([]);
      qc.invalidateQueries({ queryKey: ['cargo-list'] });
    },
    onError: (err: any) => {
      const data = err?.response?.data;
      setErrorMsg(data?.message || 'Không thể tiếp nhận hàng ký gửi');
      setSuggestedTrips(data?.suggestedTrips ?? []);
    },
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 max-w-xl space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Tiếp nhận hàng ký gửi &amp; Vận đơn QR</h2>
          <p className="text-xs text-slate-500 mt-0.5">Kiểm soát tải trọng khoang hàng theo chuyến và phát hành mã vận đơn QR</p>
        </div>
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 space-y-1">
            <div>{errorMsg}</div>
            {suggestedTrips.length > 0 && (
              <div className="text-xs">Gợi ý chuyến kế tiếp còn tải trọng: {suggestedTrips.map((t) => `${t.bienSo} (${t.remainingKg}kg)`).join(', ')}</div>
            )}
          </div>
        )}
        <div className="space-y-3">
          <RouteFilterBar
            routeCodes={routeCodes}
            selected={routeFilter}
            onSelect={setRouteFilter}
            counts={routeCounts}
            totalCount={schedules.length}
          />
          <select className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.maChuyen} onChange={(e) => setForm({ ...form, maChuyen: e.target.value })}>
            {filteredSchedules.length === 0 ? (
              <option value="">Chọn chuyến xe</option>
            ) : (
              filteredSchedules.map((t: any) => (
                <option key={t.maChuyen} value={t.maChuyen}>
                  {t.tuyen?.maTuyenCode} · {t.gioKhoiHanh ? formatVietnamDateTime(t.gioKhoiHanh) : ''} · {t.xe?.bienSo}
                </option>
              ))
            )}
          </select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input placeholder="Người gửi" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.nguoiGui} onChange={(e) => setForm({ ...form, nguoiGui: e.target.value })} />
            <input placeholder="SĐT người gửi" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.sdtNguoiGui} onChange={(e) => setForm({ ...form, sdtNguoiGui: e.target.value })} />
            <input placeholder="Người nhận" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.nguoiNhan} onChange={(e) => setForm({ ...form, nguoiNhan: e.target.value })} />
            <input placeholder="SĐT người nhận" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.sdtNguoiNhan} onChange={(e) => setForm({ ...form, sdtNguoiNhan: e.target.value })} />
          </div>
          <input type="number" min={0.1} step={0.5} placeholder="Khối lượng (kg)" className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.khoiLuong} onChange={(e) => setForm({ ...form, khoiLuong: Number(e.target.value) })} />
        </div>
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Tạo vận đơn QR</Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-900">Danh sách vận đơn ký gửi</h3>
          <span className="text-xs text-slate-500">{items.length} vận đơn</span>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {items.length === 0 ? (
            <div className="px-6 py-8 text-center text-slate-500">Chưa có vận đơn ký gửi nào.</div>
          ) : (
            items.map((h) => (
              <div key={h.maHang} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-sky-700">{h.maVanDonQr}</span> — {h.nguoiGui} → {h.nguoiNhan} ({h.khoiLuong} kg)
                </div>
                <div className="text-xs text-slate-600 shrink-0">
                  <strong className="text-slate-900">{Number(h.phiCuoc).toLocaleString('vi-VN')} đ</strong> · {h.trangThai}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
