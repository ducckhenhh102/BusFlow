import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Phone, Users } from 'lucide-react';
import { apiClient, Button, StatusBadge } from '@busflow/ui';

export function HrStaffPage() {
  const qc = useQueryClient();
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hr-staff'] }),
  });

  return (
    <div className="space-y-6">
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
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Quản lý Nhân sự &amp; Tài xế</h2>
              <p className="text-xs text-slate-500">Danh sách nhân sự vận hành, tài xế và trạng thái làm việc</p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">{staff.length} nhân sự</span>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          {staff.length === 0 ? (
            <div className="px-6 py-10 text-center text-slate-500">Chưa có dữ liệu nhân sự.</div>
          ) : (
            staff.map((s) => (
              <div key={s.maNhanVien} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-sky-50/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-sky-100 text-sky-700 font-bold text-xs flex items-center justify-center shrink-0">
                    {(s.hoTen || 'N').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{s.hoTen}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                        {s.chucVu}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>{s.phongBan}</span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" /> {s.soDienThoai}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge
                    label={s.trangThaiNhanSu === 'DANG_LAM_VIEC' ? 'Đang làm việc' : s.trangThaiNhanSu === 'NGHI_VIEC' ? 'Đã nghỉ việc' : s.trangThaiNhanSu}
                    tone={s.trangThaiNhanSu === 'DANG_LAM_VIEC' ? 'success' : 'neutral'}
                  />
                  {s.trangThaiNhanSu !== 'NGHI_VIEC' && (
                    <Button variant="secondary" onClick={() => offboardMutation.mutate(s.maNhanVien)}>
                      Cho nghỉ việc
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
