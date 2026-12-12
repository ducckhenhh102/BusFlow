import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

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
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-sm text-amber-900">
          <strong>Cảnh báo bằng lái sắp hết hạn (≤ 30 ngày):</strong>{' '}
          {expiring.map((d) => `${d.hoTen} (${d.hangBangLai})`).join(', ')}
        </div>
      )}

      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Quản lý Nhân sự & Tài xế</h2>
        <div className="divide-y text-sm">
          {staff.map((s) => (
            <div key={s.maNhanVien} className="py-2 flex items-center justify-between">
              <div>
                <div className="font-semibold">{s.hoTen} — {s.chucVu}</div>
                <div className="text-xs text-slate-600">
                  {s.phongBan} | {s.soDienThoai} | Trạng thái: {s.trangThaiNhanSu}
                </div>
              </div>
              {s.trangThaiNhanSu !== 'NGHI_VIEC' && (
                <Button variant="secondary" onClick={() => offboardMutation.mutate(s.maNhanVien)}>
                  Cho nghỉ việc
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
