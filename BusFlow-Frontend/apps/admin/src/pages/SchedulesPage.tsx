import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiClient,
  Button,
  DataTable,
  formatVietnamDateTime,
  Modal,
  StatusBadge,
  vietnamInputToIso,
} from '@busflow/ui';

interface CrewMemberRow {
  maNhanVien: string;
  nhiemVu: string;
  nhanVien?: { maNhanVien?: string; hoTen: string };
}

interface ScheduleRow {
  maChuyen: string;
  gioKhoiHanh: string;
  giaVeCoBan: string;
  trangThai: string;
  crewVersion?: number;
  tuyen?: { maTuyenCode: string; benDi: string; benDen: string };
  xe?: { maXe: string; bienSo: string };
  phanCongs?: CrewMemberRow[];
}

interface CrewDraftItem {
  maNhanVien: string;
  hoTen?: string;
  nhiemVu: string;
}

export default function SchedulesPage() {
  const qc = useQueryClient();
  const [errorMsg, setErrorMsg] = useState('');
  const [crewError, setCrewError] = useState('');
  const [hasVersionConflict, setHasVersionConflict] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [swapTripId, setSwapTripId] = useState<string | null>(null);
  const [crewTripId, setCrewTripId] = useState<string | null>(null);
  const [modalCrewVersion, setModalCrewVersion] = useState<number | undefined>(undefined);
  const [crewDraft, setCrewDraft] = useState<CrewDraftItem[]>([]);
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
    mutationFn: async () =>
      apiClient.post('/api/v1/schedules', {
        ...createForm,
        gioKhoiHanh: vietnamInputToIso(createForm.gioKhoiHanh),
      }),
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
    mutationFn: async (assignments: { maNhanVien: string; nhiemVu: string }[]) => {
      const payload =
        modalCrewVersion !== undefined
          ? { expectedVersion: modalCrewVersion, assignments }
          : { assignments };
      return apiClient.post(`/api/v1/schedules/${crewTripId}/assignments`, payload);
    },
    onSuccess: () => {
      setErrorMsg('');
      setCrewError('');
      setHasVersionConflict(false);
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setCrewTripId(null);
      setModalCrewVersion(undefined);
      setCrewForm({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });
    },
    onError: (err: any) => {
      const data = err?.response?.data;
      if (err?.response?.status === 409 && data?.code === 'CREW_VERSION_CONFLICT') {
        setHasVersionConflict(true);
        setCrewError(data?.message || 'Danh sách kíp lái đã được cập nhật bởi người khác. Vui lòng tải lại.');
        return;
      }
      setCrewError(data?.message || 'Không thể phân công kíp lái');
    },
  });

  const applyTripSnapshotToModal = (trip: ScheduleRow) => {
    setModalCrewVersion(trip.crewVersion);
    setCrewDraft(
      (trip.phanCongs ?? []).map((p) => ({
        maNhanVien: p.maNhanVien || p.nhanVien?.maNhanVien || '',
        hoTen: p.nhanVien?.hoTen,
        nhiemVu: p.nhiemVu,
      })),
    );
  };

  const openCrewModal = (trip: ScheduleRow) => {
    setCrewError('');
    setHasVersionConflict(false);
    setCrewTripId(trip.maChuyen);
    applyTripSnapshotToModal(trip);
    setCrewForm({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });
  };

  const reloadLatestCrew = async () => {
    if (!crewTripId) return;
    const res = await apiClient.get('/api/v1/schedules');
    const latestTrips: ScheduleRow[] = res.data ?? [];
    qc.setQueryData(['schedules'], latestTrips);
    const updated = latestTrips.find((t) => t.maChuyen === crewTripId);
    if (updated) {
      applyTripSnapshotToModal(updated);
      setCrewError('');
      setHasVersionConflict(false);
    }
  };

  const addDraftMember = () => {
    const id = crewForm.maNhanVien.trim();
    if (!id) return;
    if (crewDraft.some((m) => m.maNhanVien === id)) {
      setCrewError('Nhân viên đã có trong danh sách phân công của chuyến này');
      return;
    }
    setCrewError('');
    setCrewDraft([...crewDraft, { maNhanVien: id, nhiemVu: crewForm.nhiemVu }]);
    setCrewForm({ maNhanVien: '', nhiemVu: crewForm.nhiemVu });
  };

  const submitCrew = () => {
    const pendingId = crewForm.maNhanVien.trim();
    const finalList = [...crewDraft];
    if (pendingId) {
      if (finalList.some((m) => m.maNhanVien === pendingId)) {
        setCrewError('Nhân viên đã có trong danh sách phân công của chuyến này');
        return;
      }
      finalList.push({ maNhanVien: pendingId, nhiemVu: crewForm.nhiemVu });
    }
    if (finalList.length === 0) {
      setCrewError('Danh sách phân công phải có ít nhất 1 nhân viên');
      return;
    }
    crewMutation.mutate(finalList.map(({ maNhanVien, nhiemVu }) => ({ maNhanVien, nhiemVu })));
  };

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
          { header: 'Khởi hành', render: (s) => formatVietnamDateTime(s.gioKhoiHanh) },
          { header: 'Giá cơ bản', render: (s) => `${Number(s.giaVeCoBan).toLocaleString()} đ` },
          {
            header: 'Kíp lái',
            render: (s) => s.phanCongs?.map((p) => `${p.nhanVien?.hoTen ?? p.maNhanVien} (${p.nhiemVu})`).join(', ') || 'Chưa phân công',
          },
          { header: 'Trạng thái', render: (s) => <StatusBadge label={s.trangThai} tone="success" /> },
          {
            header: 'Thao tác',
            render: (s) => (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => openCrewModal(s)}>Phân công</Button>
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
          <input aria-label="Giờ khởi hành" type="datetime-local" className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.gioKhoiHanh} onChange={(e) => setCreateForm({ ...createForm, gioKhoiHanh: e.target.value })} />
          <input type="number" placeholder="Giá vé cơ bản" className="w-full border rounded px-3 py-1.5 text-sm" value={createForm.giaVeCoBan} onChange={(e) => setCreateForm({ ...createForm, giaVeCoBan: Number(e.target.value) })} />
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Lưu chuyến</Button>
        </div>
      </Modal>

      <Modal open={Boolean(crewTripId)} title="Phân công kíp lái" onClose={() => setCrewTripId(null)}>
        <div className="space-y-3">
          {crewError && (
            <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <p>{crewError}</p>
              {hasVersionConflict && (
                <Button type="button" variant="secondary" onClick={reloadLatestCrew}>
                  Tải lại danh sách mới nhất
                </Button>
              )}
            </div>
          )}
          {crewDraft.length > 0 && (
            <div className="space-y-1.5 border rounded p-2 bg-slate-50">
              <div className="text-xs font-semibold text-slate-600">Kíp lái hiện tại</div>
              {crewDraft.map((m) => (
                <div key={m.maNhanVien} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-800">{m.hoTen || m.maNhanVien}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-white border text-slate-700">{m.nhiemVu}</span>
                    <button
                      type="button"
                      className="text-red-600 hover:underline"
                      onClick={() => setCrewDraft(crewDraft.filter((x) => x.maNhanVien !== m.maNhanVien))}
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-2">
            <input placeholder="Mã nhân viên (UUID)" className="w-full border rounded px-3 py-1.5 text-sm" value={crewForm.maNhanVien} onChange={(e) => setCrewForm({ ...crewForm, maNhanVien: e.target.value })} />
            <div className="flex gap-2">
              <select className="flex-1 border rounded px-3 py-1.5 text-sm" value={crewForm.nhiemVu} onChange={(e) => setCrewForm({ ...crewForm, nhiemVu: e.target.value })}>
                <option value="TAI_XE_CHINH">TAI_XE_CHINH</option>
                <option value="TAI_XE_PHU">TAI_XE_PHU</option>
                <option value="PHU_XE">PHU_XE</option>
              </select>
              <Button type="button" variant="secondary" onClick={addDraftMember}>Thêm vào danh sách</Button>
            </div>
          </div>
          <Button onClick={submitCrew} disabled={crewMutation.isPending}>Xác nhận phân công</Button>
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
