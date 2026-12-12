import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, DataTable, Modal, StatusBadge } from '@busflow/ui';

interface RouteRow {
  maTuyen: string;
  maTuyenCode: string;
  benDi: string;
  benDen: string;
  cuLy: number;
  giaToiThieu: string;
  giaToiDa: string;
  trangThai: string;
}

export default function RoutesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ maTuyenCode: '', benDi: '', benDen: '', cuLy: 100, giaToiThieu: 100000, giaToiDa: 300000 });

  const { data: routes = [] } = useQuery<RouteRow[]>({
    queryKey: ['routes'],
    queryFn: async () => (await apiClient.get('/api/v1/routes')).data,
  });

  const createMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/routes', form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['routes'] });
      setOpen(false);
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Tuyến đường & Trạm dừng</h2>
        <Button onClick={() => setOpen(true)}>Thêm tuyến</Button>
      </div>
      <DataTable
        rowKey={(r) => r.maTuyen}
        rows={routes}
        columns={[
          { header: 'Mã tuyến', render: (r) => r.maTuyenCode },
          { header: 'Hành trình', render: (r) => `${r.benDi} → ${r.benDen}` },
          { header: 'Cự ly', render: (r) => `${r.cuLy} km` },
          { header: 'Khung giá', render: (r) => `${Number(r.giaToiThieu).toLocaleString()} - ${Number(r.giaToiDa).toLocaleString()} đ` },
          { header: 'Trạng thái', render: (r) => <StatusBadge label={r.trangThai} tone={r.trangThai === 'HOAT_DONG' ? 'success' : 'neutral'} /> },
        ]}
      />
      <Modal open={open} title="Tạo tuyến mới" onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <input placeholder="Mã tuyến (VD: HN-QN)" className="w-full border rounded px-3 py-1.5 text-sm" value={form.maTuyenCode} onChange={(e) => setForm({ ...form, maTuyenCode: e.target.value })} />
          <input placeholder="Bến đi" className="w-full border rounded px-3 py-1.5 text-sm" value={form.benDi} onChange={(e) => setForm({ ...form, benDi: e.target.value })} />
          <input placeholder="Bến đến" className="w-full border rounded px-3 py-1.5 text-sm" value={form.benDen} onChange={(e) => setForm({ ...form, benDen: e.target.value })} />
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Lưu tuyến</Button>
        </div>
      </Modal>
    </div>
  );
}
