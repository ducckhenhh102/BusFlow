import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';
import { RouteFilterBar } from '../components/RouteFilterBar';

export function SurchargesPage() {
  const qc = useQueryClient();
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [form, setForm] = useState({
    maChuyen: '',
    loai: 'PHU_THU_HANH_LY' as 'PHU_THU_HANH_LY' | 'PHAT_VI_PHAM' | 'PHU_THU_KHAC',
    lyDo: '',
    soTien: 50000,
  });

  const { data: items = [] } = useQuery<any[]>({
    queryKey: ['surcharges-list'],
    queryFn: async () => (await apiClient.get('/api/v1/surcharges')).data,
  });

  const { data: schedules = [] } = useQuery<any[]>({
    queryKey: ['surcharges-schedules'],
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
    mutationFn: async () => apiClient.post('/api/v1/surcharges', form),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['surcharges-list'] }),
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 max-w-xl space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Ghi nhận Phụ thu &amp; Phạt</h2>
          <p className="text-xs text-slate-500 mt-0.5">Phụ thu hành lý quá cước hoặc biên bản phạt phát sinh theo chuyến</p>
        </div>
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
          <select className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.loai} onChange={(e) => setForm({ ...form, loai: e.target.value as any })}>
            <option value="PHU_THU_HANH_LY">Phụ thu hành lý</option>
            <option value="PHAT_VI_PHAM">Phạt vi phạm</option>
            <option value="PHU_THU_KHAC">Phụ thu khác</option>
          </select>
          <input placeholder="Lý do" className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.lyDo} onChange={(e) => setForm({ ...form, lyDo: e.target.value })} />
          <input type="number" min={1000} className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.soTien} onChange={(e) => setForm({ ...form, soTien: Number(e.target.value) })} />
        </div>
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Lưu phụ thu</Button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-900">Lịch sử phụ thu &amp; phạt</h3>
          <span className="text-xs text-slate-500">{items.length} khoản</span>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {items.length === 0 ? (
            <div className="px-6 py-8 text-center text-slate-500">Chưa có khoản phụ thu hoặc phạt nào.</div>
          ) : (
            items.map((p) => (
              <div key={p.maPhuThuPhat} className="px-6 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <strong className="text-slate-900">{p.loai}</strong> <span className="text-slate-500">— {p.lyDo}</span>
                </div>
                <div className="font-semibold text-sky-700 tabular-nums shrink-0">{Number(p.soTien).toLocaleString('vi-VN')} đ</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
