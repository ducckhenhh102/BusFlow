import React, { useMemo, useRef, useState } from 'react';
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
import { RouteFilterBar } from '../components/RouteFilterBar';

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

interface StaffOption {
  maNhanVien: string;
  hoTen: string;
  chucVu: string;
  soDienThoai?: string | null;
  hangBangLai?: string | null;
  trangThaiNhanSu?: string;
  nguoiDung?: { tenDangNhap?: string | null } | null;
}

type ScheduleTab = 'OPEN' | 'RUNNING' | 'COMPLETED';

export default function SchedulesPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ScheduleTab>('OPEN');
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [errorMsg, setErrorMsg] = useState('');
  const [crewError, setCrewError] = useState('');
  const [hasVersionConflict, setHasVersionConflict] = useState(false);
  const [isReloadingCrew, setIsReloadingCrew] = useState(false);
  const crewModalSessionRef = useRef(0);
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

  const { data: eligibleCrew = [], isLoading: loadingEligibleCrew } = useQuery<StaffOption[]>({
    queryKey: ['schedule-eligible-crew', crewTripId],
    enabled: Boolean(crewTripId),
    queryFn: async () => (await apiClient.get(`/api/v1/schedules/${crewTripId}/eligible-crew`)).data,
  });

  const normalizedCrewSearch = crewForm.maNhanVien.trim().toLowerCase();
  const filteredCrewOptions = eligibleCrew.filter((s) => {
    if (!normalizedCrewSearch) return true;
    return (
      s.maNhanVien.toLowerCase().includes(normalizedCrewSearch) ||
      s.hoTen.toLowerCase().includes(normalizedCrewSearch) ||
      (s.soDienThoai ?? '').toLowerCase().includes(normalizedCrewSearch) ||
      (s.nguoiDung?.tenDangNhap ?? '').toLowerCase().includes(normalizedCrewSearch) ||
      (s.hangBangLai ?? '').toLowerCase().includes(normalizedCrewSearch)
    );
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
    mutationFn: async (vars: {
      tripId: string;
      expectedVersion?: number;
      assignments: { maNhanVien: string; nhiemVu: string }[];
      sessionId: number;
    }) => {
      const payload =
        vars.expectedVersion !== undefined
          ? { expectedVersion: vars.expectedVersion, assignments: vars.assignments }
          : { assignments: vars.assignments };
      return apiClient.post(`/api/v1/schedules/${vars.tripId}/assignments`, payload);
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      if (crewModalSessionRef.current !== vars.sessionId) return;
      setErrorMsg('');
      setCrewError('');
      setHasVersionConflict(false);
      setCrewTripId(null);
      setModalCrewVersion(undefined);
      setCrewDraft([]);
      setCrewForm({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });
    },
    onError: (err: any, vars) => {
      if (crewModalSessionRef.current !== vars.sessionId) return;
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

  const closeCrewModal = () => {
    crewModalSessionRef.current += 1;
    setCrewTripId(null);
    setModalCrewVersion(undefined);
    setCrewDraft([]);
    setCrewError('');
    setHasVersionConflict(false);
    setIsReloadingCrew(false);
    setCrewForm({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });
  };

  const openCrewModal = (trip: ScheduleRow) => {
    crewModalSessionRef.current += 1;
    setCrewError('');
    setHasVersionConflict(false);
    setIsReloadingCrew(false);
    setCrewTripId(trip.maChuyen);
    applyTripSnapshotToModal(trip);
    setCrewForm({ maNhanVien: '', nhiemVu: 'TAI_XE_CHINH' });
  };

  const reloadLatestCrew = async () => {
    if (!crewTripId || isReloadingCrew) return;
    const sessionId = crewModalSessionRef.current;
    const targetTripId = crewTripId;
    setIsReloadingCrew(true);
    try {
      const res = await apiClient.get('/api/v1/schedules');
      const latestTrips: ScheduleRow[] = res.data ?? [];
      qc.setQueryData(['schedules'], latestTrips);
      if (crewModalSessionRef.current !== sessionId) return;
      const updated = latestTrips.find((t) => t.maChuyen === targetTripId);
      if (updated) {
        applyTripSnapshotToModal(updated);
        setCrewError('');
        setHasVersionConflict(false);
      } else {
        setCrewError('Không tìm thấy chuyến xe sau khi tải lại danh sách.');
      }
    } catch {
      if (crewModalSessionRef.current !== sessionId) return;
      setCrewError('Không thể tải lại danh sách kíp lái mới nhất. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      if (crewModalSessionRef.current === sessionId) {
        setIsReloadingCrew(false);
      }
    }
  };

  const addStaffToDraft = (staff: StaffOption, roleOverride?: string) => {
    if (crewDraft.some((m) => m.maNhanVien === staff.maNhanVien)) {
      setCrewError('Nhân viên đã có trong danh sách phân công của chuyến này');
      return;
    }
    const nhiemVu =
      roleOverride ||
      (staff.chucVu === 'PHU_XE'
        ? 'PHU_XE'
        : crewDraft.some((m) => m.nhiemVu === 'TAI_XE_CHINH')
          ? 'TAI_XE_PHU'
          : crewForm.nhiemVu === 'PHU_XE'
            ? 'TAI_XE_CHINH'
            : crewForm.nhiemVu);
    setCrewError('');
    setCrewDraft([...crewDraft, { maNhanVien: staff.maNhanVien, hoTen: staff.hoTen, nhiemVu }]);
    setCrewForm({ maNhanVien: '', nhiemVu: crewForm.nhiemVu });
  };

  const addDraftMember = () => {
    const raw = crewForm.maNhanVien.trim();
    if (!raw) return;
    const exactMatch = eligibleCrew.find(
      (s) =>
        s.maNhanVien.toLowerCase() === raw.toLowerCase() ||
        (s.nguoiDung?.tenDangNhap ?? '').toLowerCase() === raw.toLowerCase(),
    );
    const id = exactMatch?.maNhanVien ?? raw;
    if (crewDraft.some((m) => m.maNhanVien === id)) {
      setCrewError('Nhân viên đã có trong danh sách phân công của chuyến này');
      return;
    }
    setCrewError('');
    setCrewDraft([...crewDraft, { maNhanVien: id, hoTen: exactMatch?.hoTen, nhiemVu: crewForm.nhiemVu }]);
    setCrewForm({ maNhanVien: '', nhiemVu: crewForm.nhiemVu });
  };

  const submitCrew = () => {
    if (!crewTripId || crewMutation.isPending || isReloadingCrew) return;
    const rawPending = crewForm.maNhanVien.trim();
    const matchedPending = rawPending
      ? eligibleCrew.find(
          (s) =>
            s.maNhanVien.toLowerCase() === rawPending.toLowerCase() ||
            (s.nguoiDung?.tenDangNhap ?? '').toLowerCase() === rawPending.toLowerCase(),
        )
      : undefined;
    const pendingId = matchedPending?.maNhanVien ?? rawPending;
    const finalList = [...crewDraft];
    if (pendingId) {
      if (finalList.some((m) => m.maNhanVien === pendingId)) {
        setCrewError('Nhân viên đã có trong danh sách phân công của chuyến này');
        return;
      }
      finalList.push({ maNhanVien: pendingId, hoTen: matchedPending?.hoTen, nhiemVu: crewForm.nhiemVu });
    }
    if (finalList.length === 0) {
      setCrewError('Danh sách phân công phải có ít nhất 1 nhân viên');
      return;
    }
    crewMutation.mutate({
      tripId: crewTripId,
      expectedVersion: modalCrewVersion,
      assignments: finalList.map(({ maNhanVien, nhiemVu }) => ({ maNhanVien, nhiemVu })),
      sessionId: crewModalSessionRef.current,
    });
  };

  const openSchedules = schedules.filter(
    (s) => s.trangThai === 'MO_BAN' || s.trangThai === 'SAN_SANG' || s.trangThai === 'NHAP',
  );
  const runningSchedules = schedules.filter((s) => s.trangThai === 'DANG_CHAY');
  const completedSchedules = schedules.filter(
    (s) => s.trangThai === 'HOAN_THANH' || s.trangThai === 'DA_HUY',
  );

  const tabSchedules =
    activeTab === 'OPEN'
      ? openSchedules
      : activeTab === 'RUNNING'
        ? runningSchedules
        : completedSchedules;

  const routeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    tabSchedules.forEach((s) => {
      const code = s.tuyen?.maTuyenCode;
      if (code) map[code] = (map[code] ?? 0) + 1;
    });
    return map;
  }, [tabSchedules]);

  const routeCodes = useMemo(() => {
    const all = new Set<string>();
    schedules.forEach((s) => {
      if (s.tuyen?.maTuyenCode) all.add(s.tuyen.maTuyenCode);
    });
    return Array.from(all).sort();
  }, [schedules]);

  const visibleSchedules =
    routeFilter === 'ALL'
      ? tabSchedules
      : tabSchedules.filter((s) => s.tuyen?.maTuyenCode === routeFilter);

  const tabs: { id: ScheduleTab; label: string; count: number; activeClass: string }[] = [
    {
      id: 'OPEN',
      label: 'Đang mở bán',
      count: openSchedules.length,
      activeClass: 'bg-sky-600 text-white border-sky-600',
    },
    {
      id: 'RUNNING',
      label: 'Đang chạy',
      count: runningSchedules.length,
      activeClass: 'bg-amber-600 text-white border-amber-600',
    },
    {
      id: 'COMPLETED',
      label: 'Đã hoàn thành',
      count: completedSchedules.length,
      activeClass: 'bg-slate-700 text-white border-slate-700',
    },
  ];

  const getStatusTone = (trangThai: string): 'success' | 'warning' | 'danger' | 'neutral' => {
    if (trangThai === 'MO_BAN') return 'success';
    if (trangThai === 'DANG_CHAY' || trangThai === 'SAN_SANG') return 'warning';
    if (trangThai === 'DA_HUY') return 'danger';
    return 'neutral';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Lịch chạy & Phân công kíp lái</h2>
        <Button onClick={() => setOpenCreate(true)}>Tạo chuyến</Button>
      </div>

      {/* 3 STATUS TABS */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc lịch chạy theo trạng thái">
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold transition-all ${
                isSelected
                  ? `${tab.activeClass} shadow-xs`
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ROUTE FILTER PILLS */}
      <RouteFilterBar
        routeCodes={routeCodes}
        selected={routeFilter}
        onSelect={setRouteFilter}
        counts={routeCounts}
        totalCount={tabSchedules.length}
      />

      {errorMsg && <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div>}
      <DataTable
        rowKey={(s) => s.maChuyen}
        rows={visibleSchedules}
        columns={[
          { header: 'Tuyến', render: (s) => s.tuyen?.maTuyenCode ?? '-' },
          { header: 'Xe', render: (s) => s.xe?.bienSo ?? '-' },
          { header: 'Khởi hành', render: (s) => formatVietnamDateTime(s.gioKhoiHanh) },
          { header: 'Giá cơ bản', render: (s) => `${Number(s.giaVeCoBan).toLocaleString()} đ` },
          {
            header: 'Kíp lái',
            render: (s) => s.phanCongs?.map((p) => `${p.nhanVien?.hoTen ?? p.maNhanVien} (${p.nhiemVu})`).join(', ') || 'Chưa phân công',
          },
          { header: 'Trạng thái', render: (s) => <StatusBadge label={s.trangThai} tone={getStatusTone(s.trangThai)} /> },
          {
            header: 'Thao tác',
            render: (s) =>
              s.trangThai === 'HOAN_THANH' || s.trangThai === 'DA_HUY' ? (
                <span className="text-xs text-slate-400 italic">Đã kết thúc</span>
              ) : (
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

      <Modal open={Boolean(crewTripId)} title="Phân công kíp lái" onClose={closeCrewModal}>
        <div className="space-y-3">
          {crewError && (
            <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
              <p>{crewError}</p>
              {hasVersionConflict && (
                <Button type="button" variant="secondary" onClick={reloadLatestCrew} disabled={isReloadingCrew}>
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
          <div className="space-y-2.5">
            <input
              aria-label="Tìm hoặc nhập mã nhân viên"
              placeholder="Tìm theo tên, SĐT, mã tài xế (UUID)..."
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={crewForm.maNhanVien}
              onChange={(e) => setCrewForm({ ...crewForm, maNhanVien: e.target.value })}
            />
            <div className="flex gap-2">
              <select
                aria-label="Nhiệm vụ kíp lái"
                className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
                value={crewForm.nhiemVu}
                onChange={(e) => setCrewForm({ ...crewForm, nhiemVu: e.target.value })}
              >
                <option value="TAI_XE_CHINH">TAI_XE_CHINH (Tài xế chính)</option>
                <option value="TAI_XE_PHU">TAI_XE_PHU (Tài xế phụ)</option>
                <option value="PHU_XE">PHU_XE (Phụ xe)</option>
              </select>
              <Button type="button" variant="secondary" onClick={addDraftMember}>Thêm vào danh sách</Button>
            </div>

            {(loadingEligibleCrew || eligibleCrew.length > 0) && (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-600 flex items-center justify-between gap-2">
                  <span>
                    {loadingEligibleCrew
                      ? 'Đang lọc tài xế đủ điều kiện...'
                      : `Tài xế / phụ xe đủ điều kiện nhận chuyến (${filteredCrewOptions.length})`}
                  </span>
                  {normalizedCrewSearch && (
                    <button
                      type="button"
                      className="text-sky-600 hover:underline font-medium shrink-0"
                      onClick={() => setCrewForm({ ...crewForm, maNhanVien: '' })}
                    >
                      Xóa tìm kiếm
                    </button>
                  )}
                </div>
                {!loadingEligibleCrew && (
                  <div className="px-3 py-1 bg-sky-50/50 border-b border-slate-100 text-[10px] text-sky-800">
                    Chỉ hiển thị nhân sự còn hạn bằng lái phù hợp xe và đủ giờ nghỉ (không trùng lịch / quá giờ).
                  </div>
                )}
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {filteredCrewOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">
                      Không tìm thấy tài xế khớp với &ldquo;{crewForm.maNhanVien.trim()}&rdquo;
                    </div>
                  ) : (
                    filteredCrewOptions.map((s) => {
                      const alreadyAdded = crewDraft.some((m) => m.maNhanVien === s.maNhanVien);
                      return (
                        <div
                          key={s.maNhanVien}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-sky-50/50 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-900 truncate">{s.hoTen}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                {s.chucVu === 'TAI_XE' ? 'Tài xế' : 'Phụ xe'}
                              </span>
                              {s.hangBangLai && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-semibold">
                                  Bằng {s.hangBangLai}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                              {s.maNhanVien.slice(0, 8)}…{s.soDienThoai ? ` • ${s.soDienThoai}` : ''}
                            </div>
                          </div>
                          {alreadyAdded ? (
                            <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold shrink-0">
                              Đã chọn
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addStaffToDraft(s)}
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold shrink-0 transition-colors"
                            >
                              + Chọn
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          <Button onClick={submitCrew} disabled={crewMutation.isPending || isReloadingCrew}>Xác nhận phân công</Button>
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
