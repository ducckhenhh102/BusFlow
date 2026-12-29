import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Phone, Search, Users } from 'lucide-react';
import { apiClient, Button, Modal, StatusBadge } from '@busflow/ui';

type StaffStatusTab = 'ALL' | 'DANG_LAM_VIEC' | 'NGHI_VIEC';

const POSITION_LABELS: Record<string, string> = {
  TAI_XE: 'Tài xế',
  PHU_XE: 'Phụ xe',
  DIEU_HANH: 'Điều hành',
  BAN_VE: 'Bán vé',
  DOI_XE: 'Đội xe',
  KE_TOAN: 'Kế toán',
  NHAN_SU: 'Nhân sự',
  CSKH: 'CSKH',
  ADMIN: 'Quản trị',
  LANH_DAO: 'Lãnh đạo',
};

export function HrStaffPage() {
  const qc = useQueryClient();
  const [statusTab, setStatusTab] = useState<StaffStatusTab>('ALL');
  const [positionFilter, setPositionFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [confirmOffboard, setConfirmOffboard] = useState<any | null>(null);

  const { data: staff = [] } = useQuery<any[]>({
    queryKey: ['hr-staff'],
    queryFn: async () => (await apiClient.get('/api/v1/hr/staff')).data,
  });
  const { data: expiring = [] } = useQuery<any[]>({
    queryKey: ['hr-expiring-licenses'],
    queryFn: async () => (await apiClient.get('/api/v1/hr/drivers/expiring-licenses?days=30')).data,
  });

  const offboardMutation = useMutation({
    mutationFn: async (id: string) => apiClient.patch(`/api/v1/hr/staff/${id}`, { trangThaiNhanSu: 'NGHI_VIEC' }),
    onSuccess: () => {
      setConfirmOffboard(null);
      qc.invalidateQueries({ queryKey: ['hr-staff'] });
    },
  });

  const availablePositions = useMemo(() => {
    const set = new Set<string>();
    staff.forEach((s) => {
      if (s.chucVu) set.add(s.chucVu);
    });
    return Array.from(set).sort();
  }, [staff]);

  const activeCount = staff.filter((s) => s.trangThaiNhanSu === 'DANG_LAM_VIEC').length;
  const resignedCount = staff.filter((s) => s.trangThaiNhanSu === 'NGHI_VIEC').length;

  const normalizedQuery = searchTerm.trim().toLowerCase();
  const filteredStaff = useMemo(() => {
    return staff.filter((s) => {
      if (statusTab === 'DANG_LAM_VIEC' && s.trangThaiNhanSu !== 'DANG_LAM_VIEC') return false;
      if (statusTab === 'NGHI_VIEC' && s.trangThaiNhanSu !== 'NGHI_VIEC') return false;
      if (positionFilter !== 'ALL' && s.chucVu !== positionFilter) return false;
      if (!normalizedQuery) return true;
      return (
        (s.hoTen ?? '').toLowerCase().includes(normalizedQuery) ||
        (s.maNhanVien ?? '').toLowerCase().includes(normalizedQuery) ||
        (s.soDienThoai ?? '').toLowerCase().includes(normalizedQuery) ||
        (s.phongBan ?? '').toLowerCase().includes(normalizedQuery) ||
        (s.hangBangLai ?? '').toLowerCase().includes(normalizedQuery) ||
        (s.nguoiDung?.tenDangNhap ?? '').toLowerCase().includes(normalizedQuery)
      );
    });
  }, [staff, statusTab, positionFilter, normalizedQuery]);

  const statusTabs: { id: StaffStatusTab; label: string; count: number; activeClass: string }[] = [
    { id: 'ALL', label: 'Tất cả', count: staff.length, activeClass: 'bg-sky-600 text-white border-sky-600' },
    { id: 'DANG_LAM_VIEC', label: 'Đang làm việc', count: activeCount, activeClass: 'bg-emerald-600 text-white border-emerald-600' },
    { id: 'NGHI_VIEC', label: 'Đã nghỉ việc', count: resignedCount, activeClass: 'bg-slate-700 text-white border-slate-700' },
  ];

  const copyStaffId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 2000);
    } catch {
      window.prompt('Mã nhân viên (UUID):', id);
    }
  };

  return (
    <div className="space-y-5">
      {expiring.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Cảnh báo bằng lái sắp hết hạn (≤ 30 ngày):</strong>{' '}
            {expiring.map((d) => `${d.hoTen} (${d.hangBangLai})`).join(', ')}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Quản lý Nhân sự &amp; Tài xế</h2>
              <p className="text-xs text-slate-500">Danh sách nhân sự vận hành, tài xế và trạng thái làm việc</p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Hiển thị {filteredStaff.length} / {staff.length} nhân sự
          </span>
        </div>

        {/* FILTER BAR */}
        <div className="px-6 py-3.5 border-b border-slate-100 bg-white space-y-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc trạng thái nhân sự">
            {statusTabs.map((tab) => {
              const isSelected = statusTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setStatusTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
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

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                aria-label="Tìm nhân sự"
                placeholder="Tìm theo tên, SĐT, mã nhân viên, phòng ban, hạng bằng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              />
            </div>
            <select
              aria-label="Lọc theo chức vụ"
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="sm:w-52 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            >
              <option value="ALL">Tất cả chức vụ</option>
              {availablePositions.map((pos) => (
                <option key={pos} value={pos}>
                  {POSITION_LABELS[pos] ? `${POSITION_LABELS[pos]} (${pos})` : pos}
                </option>
              ))}
            </select>
            {(searchTerm || positionFilter !== 'ALL' || statusTab !== 'ALL') && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearchTerm('');
                  setPositionFilter('ALL');
                  setStatusTab('ALL');
                }}
              >
                Đặt lại
              </Button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          {filteredStaff.length === 0 ? (
            <div className="px-6 py-10 text-center text-slate-500">Không tìm thấy nhân sự phù hợp bộ lọc.</div>
          ) : (
            filteredStaff.map((s) => (
              <div key={s.maNhanVien} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-sky-50/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-sky-100 text-sky-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {(s.hoTen || 'N').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{s.hoTen}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                        {POSITION_LABELS[s.chucVu] ?? s.chucVu}
                      </span>
                      {s.hangBangLai && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[11px] font-semibold">
                          Bằng {s.hangBangLai}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>{s.phongBan}</span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" /> {s.soDienThoai}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyStaffId(s.maNhanVien)}
                        className="font-mono text-[11px] text-slate-400 hover:text-sky-600 transition-colors"
                        title="Bấm để sao chép mã nhân viên đầy đủ"
                      >
                        {copiedId === s.maNhanVien ? 'Đã sao chép mã ✓' : `Mã: ${s.maNhanVien.slice(0, 8)}…`}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge
                    label={s.trangThaiNhanSu === 'DANG_LAM_VIEC' ? 'Đang làm việc' : s.trangThaiNhanSu === 'NGHI_VIEC' ? 'Đã nghỉ việc' : s.trangThaiNhanSu}
                    tone={s.trangThaiNhanSu === 'DANG_LAM_VIEC' ? 'success' : 'neutral'}
                  />
                  {s.trangThaiNhanSu !== 'NGHI_VIEC' && (
                    <Button variant="secondary" onClick={() => setConfirmOffboard(s)}>
                      Cho nghỉ việc
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        open={Boolean(confirmOffboard)}
        title="Xác nhận cho nhân sự nghỉ việc"
        onClose={() => !offboardMutation.isPending && setConfirmOffboard(null)}
      >
        {confirmOffboard && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
              <div className="font-semibold">
                Bạn có chắc chắn muốn chuyển nhân sự <strong>{confirmOffboard.hoTen}</strong> sang trạng thái{' '}
                <strong>Đã nghỉ việc</strong>?
              </div>
              <div className="text-xs text-rose-700">
                Chức vụ: {POSITION_LABELS[confirmOffboard.chucVu] ?? confirmOffboard.chucVu}
                {confirmOffboard.soDienThoai ? ` • SĐT: ${confirmOffboard.soDienThoai}` : ''}
              </div>
              <p className="text-xs text-rose-700 pt-1">
                Sau khi xác nhận, nhân sự này sẽ không thể được phân công lên các chuyến xe mới.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={offboardMutation.isPending}
                onClick={() => setConfirmOffboard(null)}
              >
                Hủy bỏ
              </Button>
              <Button
                variant="danger"
                disabled={offboardMutation.isPending}
                onClick={() => offboardMutation.mutate(confirmOffboard.maNhanVien)}
              >
                {offboardMutation.isPending ? 'Đang xử lý...' : 'Xác nhận cho nghỉ việc'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
