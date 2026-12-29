import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, canAccess, useAuth } from '@busflow/ui';

export function DynamicPricingPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const canApprove = Boolean(user && canAccess(user, ['ADMIN'], ['ADMIN', 'LANH_DAO']));
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  const { data: proposals = [] } = useQuery<any[]>({
    queryKey: ['pricing-proposals'],
    queryFn: async () => (await apiClient.get('/api/v1/pricing/proposals')).data,
  });

  const [trip, setTrip] = useState('');
  const [message, notify] = useState('');
  const { data: trips = [] } = useQuery<any[]>({
    queryKey: ['schedules'],
    enabled: user?.chucVu === 'DIEU_HANH',
    queryFn: async () => (await apiClient.get('/api/v1/schedules')).data,
  });
  const suggest = useMutation({
    mutationFn: () => apiClient.post('/api/v1/pricing/trips/' + trip + '/suggest'),
    onSuccess: (res) => {
      notify(res.data.reason || 'Đã gửi đề xuất để duyệt');
      qc.invalidateQueries({ queryKey: ['pricing-proposals'] });
    },
    onError: () => notify('Không tạo được đề xuất cho chuyến này'),
  });
  const approveMutation = useMutation({
    mutationFn: async (maDeXuat: string) => apiClient.post(`/api/v1/pricing/proposals/${maDeXuat}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pricing-proposals'] }),
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ maDeXuat, lyDoTuChoi }: { maDeXuat: string; lyDoTuChoi: string }) =>
      apiClient.post(`/api/v1/pricing/proposals/${maDeXuat}/reject`, { lyDoTuChoi }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pricing-proposals'] }),
  });

  return (
    <div className="bg-white rounded-xl border p-5 space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Đề xuất giá linh hoạt (Dynamic Pricing)</h2>
      {user?.chucVu === 'DIEU_HANH' && (
        <div className="flex gap-2 flex-wrap">
          <select
            aria-label="Chuyến cần định giá"
            value={trip}
            onChange={(e) => setTrip(e.target.value)}
            className="border rounded p-2"
          >
            <option value="">Chọn chuyến đang mở bán</option>
            {trips
              .filter((t) => t.trangThai === 'MO_BAN')
              .map((t) => (
                <option key={t.maChuyen} value={t.maChuyen}>
                  {t.tuyen?.maTuyenCode} · {new Date(t.gioKhoiHanh).toLocaleString('vi-VN')}
                </option>
              ))}
          </select>
          <Button disabled={!trip || suggest.isPending} onClick={() => suggest.mutate()}>
            Đề xuất giá
          </Button>
          <p role="status">{message}</p>
        </div>
      )}
      {(approveMutation.isError || rejectMutation.isError) && (
        <p role="alert">Không thể xử lý. Kiểm tra lại trạng thái và quyền duyệt.</p>
      )}
      <div className="divide-y text-sm">
        {proposals.map((p) => (
          <div key={p.maDeXuat} className="py-3 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-semibold">
                {p.chuyen?.tuyen?.maTuyenCode || p.maChuyen}: {Number(p.giaHienTai).toLocaleString('vi-VN')} đ →{' '}
                <span className="text-blue-700">{Number(p.giaDeXuat).toLocaleString('vi-VN')} đ</span>
              </div>
              <div className="text-xs text-slate-600">
                Lấp đầy: {p.tyLeLapDay}% | Lý do: {p.lyDoDeXuat} | Trạng thái: <strong>{p.trangThai}</strong>
              </div>
            </div>
            {canApprove && (!p.nguoiLap || p.nguoiLap !== user?.maNguoiDung) && p.trangThai === 'CHO_DUYET' && (
              <div className="flex items-center gap-2">
                <Button onClick={() => approveMutation.mutate(p.maDeXuat)} disabled={approveMutation.isPending}>
                  Phê duyệt giá
                </Button>
                <input
                  placeholder="Lý do từ chối"
                  className="border rounded px-2 py-1 text-xs"
                  value={rejectReason[p.maDeXuat] ?? ''}
                  onChange={(e) => setRejectReason({ ...rejectReason, [p.maDeXuat]: e.target.value })}
                />
                <Button
                  variant="secondary"
                  onClick={() =>
                    rejectMutation.mutate({
                      maDeXuat: p.maDeXuat,
                      lyDoTuChoi: rejectReason[p.maDeXuat] || 'Không phù hợp thị trường',
                    })
                  }
                >
                  Từ chối
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
