import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, DataTable, Modal, StatusBadge } from '@busflow/ui';

interface ScheduleRow {
  maChuyen: string;
  gioKhoiHanh: string;
  giaVeCoBan: string;
  trangThai: string;
  tuyen?: { maTuyenCode: string; benDi: string; benDen: string };
  xe?: { maXe: string; bienSo: string };
  phanCongs?: { nhanVien: { hoTen: string }; nhiemVu: string }[];
}

export default function SchedulesPage() {
  const qc = useQueryClient();
  const [errorMsg, setErrorMsg] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [swapTripId, setSwapTripId] = useState<string | null>(null);
  const [crewTripId, setCrewTripId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({ maTuyen: '', maXe: '', gioKhoiHanh: '', giaVeCoBan: 150000 });
  const [swapForm, setSwapForm] = useState({ maXeMoi: '', lyDo: '' });
  const [crewForm, setCrewForm] = useState({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });

  const { data: schedules = [] } = useQuery<ScheduleRow[]>({
    queryKey: ['schedules'],
    queryFn: async () => (await apiClient.get('/api/v1/schedules')).data,
  });

  const { data: routes = [] } = useQuery<{ maTuyen: string; maTuyenCode: string }[]>({
    queryKey: ['routes'],
    queryFn: async () => (await apiClient.get('/api/v1/routes')).data,
  });

  const { data: vehicles = [] } = useQuery<{ maXe: string; bienSo: string }[]>({
    queryKey: ['vehicles'],
    queryFn: async () => (await apiClient.get('/api/v1/vehicles')).data,
  });

  const createMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/schedules', createForm),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setOpenCreate(false);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể tạo chuyến xe'),
  });

  const swapMutation = useMutation({
    mutationFn: async () => apiClient.post(`/api/v1/schedules/${swapTripId}/swap-vehicle`, swapForm),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setSwapTripId(null);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể đổi xe'),
  });

  const crewMutation = useMutation({
    mutationFn: async () =>
      apiClient.post(`/api/v1/schedules/${crewTripId}/assignments`, {
        assignments: [crewForm],
      }),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setCrewTripId(null);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể phân công kíp lái'),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Lịch chạy & Phân công kíp lái</h2>
        <Button onClick={() => setOpenCreate(true)}>Tạo chuyến</Button>
      </div>
      {errorMsg && <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div>}
      <DataTable
        rowKey={(s) => s.maChuyen}
        rows={schedules}
        columns={[
          { header: 'Tuyến', render: (s) => s.tuyen?.maTuyenCode ?? '-' },
          { header: 'Xe', render: (s) => s.xe?.bienSo ?? '-' },
          { header: 'Khởi hành', render: (s) => new Date(s.gioKhoiHanh).toLocaleString('vi-VN') },
          { header: 'Giá cơ bản', render: (s) => `${Number(s.giaVeCoBan).toLocaleString()} đ` },
          {
            header: 'Kíp lái',
            render: (s) => s.phanCongs?.map((p) => `${p.nhanVien.hoTen} (${p.nhiemVu})`).join(', ') || 'Chưa phân công',
          },
          { header: 'Trạng thái', render: (s) => <StatusBadge label={s.trangThai} tone="success" /> },
          {
            header: 'Thao tác',
            render: (s) => (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setCrewTripId(s.maChuyen)}>Phân công</Button>
                <Button variant="secondary" onClick={() => setSwapTripId(s.maChuyen)}>Đổi xe</Button>
              </div>
            ),
          },
        ]}
      />

      <Modal open={openCreate} title="Tạo chuyến xe mới" onClose={() => setOpenCreate(false)}>
        <div className="space-y-3">
          <select className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.maTuyen} onChange={(e) => setCreateForm({ ...createForm, maTuyen: e.target.value })}>
            <option value="">Chọn tuyến</option>
            {routes.map((r) => <option key={r.maTuyen} value={r.maTuyen}>{r.maTuyenCode}</option>)}
          </select>
          <select className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.maXe} onChange={(e) => setCreateForm({ ...createForm, maXe: e.target.value })}>
            <option value="">Chọn xe</option>
            {vehicles.map((v) => <option key={v.maXe} value={v.maXe}>{v.bienSo}</option>)}
          </select>
          <input type="datetime-local" className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.gioKhoiHanh} onChange={(e) => setCreateForm({ ...createForm, gioKhoiHanh: e.target.value })} />
          <input type="number" placeholder="Giá vé cơ bản" className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.giaVeCoBan} onChange={(e) => setCreateForm({ ...createForm, giaVeCoBan: Number(e.target.value) })} />
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Lưu chuyến</Button>
        </div>
      </Modal>

      <Modal open={Boolean(crewTripId)} title="Phân công kíp lái" onClose={() => setCrewTripId(null)}>
        <div className="space-y-3">
          <input placeholder="Mã nhân viên (UUID)" className="w-full border rounded px-3 py-1.5 text-sm" value={crewForm.maNhanVien} onChange={(e) => setCrewForm({ ...crewForm, maNhanVien: e.target.value })} />
          <select className="w-full border rounded px-3 py-1.5 text-sm" value={crewForm.nhiemVu} onChange={(e) => setCrewForm({ ...crewForm, nhiemVu: e.target.value })}>
            <option value="TAI_XE_CHINH">TAI_XE_CHINH</option>
            <option value="TAI_XE_PHU">TAI_XE_PHU</option>
            <option value="PHU_XE">PHU_XE</option>
          </select>
          <Button onClick={() => crewMutation.mutate()} disabled={crewMutation.isPending}>Xác nhận phân công</Button>
        </div>
      </Modal>

      <Modal open={Boolean(swapTripId)} title="Đổi phương tiện chuyến xe" onClose={() => setSwapTripId(null)}>
        <div className="space-y-3">
          <select className="w-full border rounded px-3 py-1.5 text-sm" value={swapForm.maXeMoi} onChange={(e) => setSwapForm({ ...swapForm, maXeMoi: e.target.value })}>
            <option value="">Chọn xe thay thế</option>
            {vehicles.map((v) => <option key={v.maXe} value={v.maXe}>{v.bienSo}</option>)}
          </select>
          <input placeholder="Lý do đổi xe" className="w-full border rounded px-3 py-1.5 text-sm" value={swapForm.lyDo} onChange={(e) => setSwapForm({ ...swapForm, lyDo: e.target.value })} />
          <Button onClick={() => swapMutation.mutate()} disabled={swapMutation.isPending}>Xác nhận đổi xe</Button>
        </div>
      </Modal>
    </div>
  );
}
