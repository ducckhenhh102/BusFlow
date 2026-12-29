import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Headphones } from 'lucide-react';
import { apiClient, Button, StatusBadge } from '@busflow/ui';

export function AfterSalesQueuePage() {
  const qc = useQueryClient();
  const { data: requests = [] } = useQuery<any[]>({
    queryKey: ['after-sales-requests'],
    queryFn: async () => (await apiClient.get('/api/v1/after-sales/requests')).data,
  });

  const decisionMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'APPROVE' | 'REJECT' }) =>
      apiClient.post(`/api/v1/after-sales/requests/${id}/decision`, { decision }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['after-sales-requests'] }),
  });

  const retryRefundMutation = useMutation({
    mutationFn: async (maHoanTien: string) => apiClient.post(`/api/v1/after-sales/refunds/${maHoanTien}/retry`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['after-sales-requests'] }),
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <Headphones className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Hàng đợi CSKH — Đổi/Hủy &amp; Hoàn tiền</h2>
            <p className="text-xs text-slate-500">Xử lý yêu cầu đổi vé, hủy vé và theo dõi lệnh hoàn tiền cho hành khách</p>
          </div>
        </div>
        <span className="text-xs font-medium text-slate-500">{requests.length} yêu cầu</span>
      </div>

      <div className="divide-y divide-slate-100 text-sm">
        {requests.length === 0 ? (
          <div className="px-6 py-10 text-center text-slate-500">
            Chưa có yêu cầu đổi/hủy vé nào trong hàng đợi.
          </div>
        ) : (
          requests.map((r) => (
            <div key={r.maYeuCau} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-sky-50/30">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{r.loaiYeuCau}</span>
                  <StatusBadge
                    label={r.trangThai}
                    tone={r.trangThai === 'DA_DUYET' ? 'success' : r.trangThai === 'TU_CHOI' ? 'danger' : 'warning'}
                  />
                </div>
                <div className="text-xs text-slate-500">
                  Lý do: {r.lyDo || '—'} · Phí xử lý: <strong className="text-slate-700">{Number(r.phiXuLy).toLocaleString('vi-VN')} đ</strong>
                </div>
                {(r.hoanTiens ?? []).map((ht: any) => (
                  <div key={ht.maHoanTien} className="text-xs text-amber-700 flex flex-wrap items-center gap-2 pt-0.5">
                    <span>Hoàn tiền: <strong>{Number(ht.soTien).toLocaleString('vi-VN')} đ</strong> — {ht.trangThai}</span>
                    {ht.trangThai === 'LOI' && (
                      <button
                        type="button"
                        className="text-sky-600 font-semibold hover:underline"
                        onClick={() => retryRefundMutation.mutate(ht.maHoanTien)}
                      >
                        Thử lại hoàn tiền
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {r.trangThai === 'CHO_XU_LY' && (
                <div className="flex gap-2 shrink-0">
                  <Button onClick={() => decisionMutation.mutate({ id: r.maYeuCau, decision: 'APPROVE' })}>Duyệt</Button>
                  <Button variant="secondary" onClick={() => decisionMutation.mutate({ id: r.maYeuCau, decision: 'REJECT' })}>Từ chối</Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
