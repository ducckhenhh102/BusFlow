import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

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
    <div className="bg-white rounded-xl border p-5 space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Hàng đợi CSKH — Đổi/Hủy & Hoàn tiền</h2>
      <div className="divide-y text-sm">
        {requests.map((r) => (
          <div key={r.maYeuCau} className="py-3 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="font-semibold">{r.loaiYeuCau} — Trạng thái: {r.trangThai}</div>
              <div className="text-xs text-slate-600">Lý do: {r.lyDo || '—'} | Phí: {Number(r.phiXuLy).toLocaleString('vi-VN')} đ</div>
              {(r.hoanTiens ?? []).map((ht: any) => (
                <div key={ht.maHoanTien} className="text-xs text-amber-700 flex items-center gap-2">
                  <span>Hoàn tiền: {Number(ht.soTien).toLocaleString('vi-VN')} đ — {ht.trangThai}</span>
                  {ht.trangThai === 'LOI' && (
                    <button
                      type="button"
                      className="text-blue-700 underline"
                      onClick={() => retryRefundMutation.mutate(ht.maHoanTien)}
                    >
                      Thử lại hoàn tiền
                    </button>
                  )}
                </div>
              ))}
            </div>
            {r.trangThai === 'CHO_XU_LY' && (
              <div className="flex gap-2">
                <Button onClick={() => decisionMutation.mutate({ id: r.maYeuCau, decision: 'APPROVE' })}>Duyệt</Button>
                <Button variant="secondary" onClick={() => decisionMutation.mutate({ id: r.maYeuCau, decision: 'REJECT' })}>Từ chối</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
