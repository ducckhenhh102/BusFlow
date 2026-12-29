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
  const [openRoute, setOpenRoute] = useState(false);
  const [openStop, setOpenStop] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState<RouteRow | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    maTuyenCode: '',
    benDi: '',
    benDen: '',
    cuLy: 100,
    giaToiThieu: 100000,
    giaToiDa: 300000,
  });
  const [stopForm, setStopForm] = useState({ tenTram: '', diaChi: '', tinhThanh: '' });

  const { data: routes = [] } = useQuery<RouteRow[]>({
    queryKey: ['routes'],
    queryFn: async () => (await apiClient.get('/api/v1/routes')).data,
  });

  const createRouteMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/routes', form),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['routes'] });
      setOpenRoute(false);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể tạo tuyến đường'),
  });

  const deactivateMutation = useMutation({
    mutationFn: async (maTuyen: string) =>
      apiClient.patch(`/api/v1/routes/${maTuyen}`, { trangThai: 'NGUNG_KHAI_THAC' }),
    onSuccess: () => {
      setErrorMsg('');
      setConfirmDeactivate(null);
      qc.invalidateQueries({ queryKey: ['routes'] });
    },
    onError: (err: any) => {
      setConfirmDeactivate(null);
      setErrorMsg(err?.response?.data?.message || 'Không thể ngừng khai thác tuyến');
    },
  });

  const createStopMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/stops', stopForm),
    onSuccess: () => {
      setErrorMsg('');
      setOpenStop(false);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể tạo trạm dừng'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Tuyến đường &amp; Trạm dừng</h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setOpenStop(true)}>Thêm trạm</Button>
          <Button onClick={() => setOpenRoute(true)}>Thêm tuyến</Button>
        </div>
      </div>
      {errorMsg && <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{errorMsg}</div>}
      <DataTable
        rowKey={(r) => r.maTuyen}
        rows={routes}
        columns={[
          { header: 'Mã tuyến', render: (r) => r.maTuyenCode },
          { header: 'Hành trình', render: (r) => `${r.benDi} → ${r.benDen}` },
          { header: 'Cự ly', render: (r) => `${r.cuLy} km` },
          { header: 'Khung giá', render: (r) => `${Number(r.giaToiThieu).toLocaleString()} - ${Number(r.giaToiDa).toLocaleString()} đ` },
          { header: 'Trạng thái', render: (r) => <StatusBadge label={r.trangThai} tone={r.trangThai === 'HOAT_DONG' ? 'success' : 'neutral'} /> },
          {
            header: 'Thao tác',
            render: (r) =>
              r.trangThai === 'NGUNG_KHAI_THAC' ? (
                <span className="text-xs text-slate-400 italic">Đã ngừng</span>
              ) : (
                <Button variant="danger" onClick={() => setConfirmDeactivate(r)}>
                  Ngừng khai thác
                </Button>
              ),
          },
        ]}
      />
      <Modal open={openRoute} title="Tạo tuyến mới" onClose={() => setOpenRoute(false)}>
        <div className="space-y-3">
          <input placeholder="Mã tuyến (VD: HN-QN)" className="w-full border rounded px-3 py-1.5 text-sm" value={form.maTuyenCode} onChange={(e) => setForm({ ...form, maTuyenCode: e.target.value })} />
          <input placeholder="Bến đi" className="w-full border rounded px-3 py-1.5 text-sm" value={form.benDi} onChange={(e) => setForm({ ...form, benDi: e.target.value })} />
          <input placeholder="Bến đến" className="w-full border rounded px-3 py-1.5 text-sm" value={form.benDen} onChange={(e) => setForm({ ...form, benDen: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" placeholder="Cự ly (km)" className="border rounded px-2 py-1.5 text-sm" value={form.cuLy} onChange={(e) => setForm({ ...form, cuLy: Number(e.target.value) })} />
            <input type="number" placeholder="Giá tối thiểu" className="border rounded px-2 py-1.5 text-sm" value={form.giaToiThieu} onChange={(e) => setForm({ ...form, giaToiThieu: Number(e.target.value) })} />
            <input type="number" placeholder="Giá tối đa" className="border rounded px-2 py-1.5 text-sm" value={form.giaToiDa} onChange={(e) => setForm({ ...form, giaToiDa: Number(e.target.value) })} />
          </div>
          <Button onClick={() => createRouteMutation.mutate()} disabled={createRouteMutation.isPending}>Lưu tuyến</Button>
        </div>
      </Modal>
      <Modal open={openStop} title="Thêm trạm dừng" onClose={() => setOpenStop(false)}>
        <div className="space-y-3">
          <input placeholder="Tên trạm" className="w-full border rounded px-3 py-1.5 text-sm" value={stopForm.tenTram} onChange={(e) => setStopForm({ ...stopForm, tenTram: e.target.value })} />
          <input placeholder="Địa chỉ" className="w-full border rounded px-3 py-1.5 text-sm" value={stopForm.diaChi} onChange={(e) => setStopForm({ ...stopForm, diaChi: e.target.value })} />
          <input placeholder="Tỉnh / Thành" className="w-full border rounded px-3 py-1.5 text-sm" value={stopForm.tinhThanh} onChange={(e) => setStopForm({ ...stopForm, tinhThanh: e.target.value })} />
          <Button onClick={() => createStopMutation.mutate()} disabled={createStopMutation.isPending}>Lưu trạm</Button>
        </div>
      </Modal>
      <Modal
        open={Boolean(confirmDeactivate)}
        title="Xác nhận ngừng khai thác tuyến"
        onClose={() => !deactivateMutation.isPending && setConfirmDeactivate(null)}
      >
        {confirmDeactivate && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
              <div className="font-semibold">
                Bạn có chắc chắn muốn ngừng khai thác tuyến <strong>{confirmDeactivate.maTuyenCode}</strong> (
                {confirmDeactivate.benDi} → {confirmDeactivate.benDen})?
              </div>
              <p className="text-xs text-rose-700">
                Tuyến sẽ chuyển sang trạng thái NGUNG_KHAI_THAC và không thể mở bán chuyến mới.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={deactivateMutation.isPending} onClick={() => setConfirmDeactivate(null)}>
                Hủy bỏ
              </Button>
              <Button
                variant="danger"
                disabled={deactivateMutation.isPending}
                onClick={() => deactivateMutation.mutate(confirmDeactivate.maTuyen)}
              >
                {deactivateMutation.isPending ? 'Đang xử lý...' : 'Xác nhận ngừng khai thác'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
