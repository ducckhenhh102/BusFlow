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
            {canApprove && p.trangThai === 'CHO_DUYET' && (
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
