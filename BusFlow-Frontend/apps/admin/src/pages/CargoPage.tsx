import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function CargoPage() {
  const qc = useQueryClient();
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
      <div className="bg-white rounded-xl border p-5 max-w-xl space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Tiếp nhận hàng ký gửi & Vận đơn QR</h2>
        {errorMsg && (
          <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700 space-y-1">
            <div>{errorMsg}</div>
            {suggestedTrips.length > 0 && (
              <div className="text-xs">Gợi ý chuyến kế tiếp còn tải trọng: {suggestedTrips.map((t) => `${t.bienSo} (${t.remainingKg}kg)`).join(', ')}</div>
            )}
          </div>
        )}
        <input placeholder="Mã chuyến (UUID)" className="w-full border rounded px-3 py-2 text-sm" value={form.maChuyen} onChange={(e) => setForm({ ...form, maChuyen: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input placeholder="Người gửi" className="border rounded px-3 py-2 text-sm" value={form.nguoiGui} onChange={(e) => setForm({ ...form, nguoiGui: e.target.value })} />
          <input placeholder="SĐT người gửi" className="border rounded px-3 py-2 text-sm" value={form.sdtNguoiGui} onChange={(e) => setForm({ ...form, sdtNguoiGui: e.target.value })} />
          <input placeholder="Người nhận" className="border rounded px-3 py-2 text-sm" value={form.nguoiNhan} onChange={(e) => setForm({ ...form, nguoiNhan: e.target.value })} />
          <input placeholder="SĐT người nhận" className="border rounded px-3 py-2 text-sm" value={form.sdtNguoiNhan} onChange={(e) => setForm({ ...form, sdtNguoiNhan: e.target.value })} />
        </div>
        <input type="number" min={0.1} step={0.5} placeholder="Khối lượng (kg)" className="w-full border rounded px-3 py-2 text-sm" value={form.khoiLuong} onChange={(e) => setForm({ ...form, khoiLuong: Number(e.target.value) })} />
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Tạo vận đơn QR</Button>
      </div>

      <div className="bg-white rounded-xl border p-4 space-y-2">
        <h3 className="font-semibold text-slate-900">Danh sách vận đơn ký gửi</h3>
        <div className="divide-y text-sm">
          {items.map((h) => (
            <div key={h.maHang} className="py-2 flex items-center justify-between">
              <div>
                <span className="font-mono font-semibold text-blue-700">{h.maVanDonQr}</span> — {h.nguoiGui} → {h.nguoiNhan} ({h.khoiLuong} kg)
              </div>
              <div className="text-xs text-slate-600">{Number(h.phiCuoc).toLocaleString('vi-VN')} đ | {h.trangThai}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
