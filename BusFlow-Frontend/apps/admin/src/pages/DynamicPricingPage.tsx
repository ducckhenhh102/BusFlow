import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Tag } from 'lucide-react';
import { apiClient, Button, canAccess, StatusBadge, useAuth } from '@busflow/ui';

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
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <Tag className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Đề xuất giá linh hoạt (Dynamic Pricing)</h2>
            <p className="text-xs text-slate-500">Điều chỉnh giá vé theo tỷ lệ lấp đầy và nhu cầu từng chuyến</p>
          </div>
        </div>
        <span className="text-xs font-medium text-slate-500">{proposals.length} đề xuất</span>
      </div>

      <div className="divide-y divide-slate-100 text-sm">
        {proposals.length === 0 ? (
          <div className="px-6 py-10 text-center text-slate-500">
            Chưa có đề xuất điều chỉnh giá linh hoạt nào.
          </div>
        ) : (
          proposals.map((p) => (
            <div key={p.maDeXuat} className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-sky-50/30">
              <div className="space-y-1 min-w-0">
                <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                  <span>
                    {p.chuyen?.tuyen?.maTuyenCode || p.maChuyen}: {Number(p.giaHienTai).toLocaleString('vi-VN')} đ →{' '}
                    <span className="text-sky-700">{Number(p.giaDeXuat).toLocaleString('vi-VN')} đ</span>
                  </span>
                  <StatusBadge
                    label={p.trangThai}
                    tone={p.trangThai === 'DA_DUYET' ? 'success' : p.trangThai === 'TU_CHOI' ? 'danger' : 'warning'}
                  />
                </div>
                <div className="text-xs text-slate-500">
                  Lấp đầy: <strong className="text-slate-700">{p.tyLeLapDay}%</strong> · Lý do: {p.lyDoDeXuat}
                </div>
              </div>
              {canApprove && p.trangThai === 'CHO_DUYET' && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button onClick={() => approveMutation.mutate(p.maDeXuat)} disabled={approveMutation.isPending}>
                    Phê duyệt giá
                  </Button>
                  <input
                    placeholder="Lý do từ chối"
                    className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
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
          ))
        )}
      </div>
    </div>
  );
}
