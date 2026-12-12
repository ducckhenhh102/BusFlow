import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function SurchargesPage() {
  const qc = useQueryClient();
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

  const createMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/surcharges', form),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['surcharges-list'] }),
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border p-5 max-w-xl space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Ghi nhận Phụ thu & Phạt</h2>
        <input placeholder="Mã chuyến (UUID)" className="w-full border rounded px-3 py-2 text-sm" value={form.maChuyen} onChange={(e) => setForm({ ...form, maChuyen: e.target.value })} />
        <select className="w-full border rounded px-3 py-2 text-sm" value={form.loai} onChange={(e) => setForm({ ...form, loai: e.target.value as any })}>
          <option value="PHU_THU_HANH_LY">Phụ thu hành lý</option>
          <option value="PHAT_VI_PHAM">Phạt vi phạm</option>
          <option value="PHU_THU_KHAC">Phụ thu khác</option>
        </select>
        <input placeholder="Lý do" className="w-full border rounded px-3 py-2 text-sm" value={form.lyDo} onChange={(e) => setForm({ ...form, lyDo: e.target.value })} />
        <input type="number" min={1000} className="w-full border rounded px-3 py-2 text-sm" value={form.soTien} onChange={(e) => setForm({ ...form, soTien: Number(e.target.value) })} />
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Lưu phụ thu</Button>
      </div>

      <div className="bg-white rounded-xl border p-4 divide-y text-sm">
        {items.map((p) => (
          <div key={p.maPhuThuPhat} className="py-2 flex justify-between">
            <div><strong>{p.loai}</strong> — {p.lyDo}</div>
            <div>{Number(p.soTien).toLocaleString('vi-VN')} đ</div>
          </div>
        ))}
      </div>
    </div>
  );
}
