import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function ReconciliationPage() {
  const qc = useQueryClient();
  const { data } = useQuery<any>({
    queryKey: ['payments-reconciliation'],
    queryFn: async () => (await apiClient.get('/api/v1/payments/reconciliation')).data,
  });

  const refundMutation = useMutation({
    mutationFn: async (maDatVe: string) =>
      apiClient.post(`/api/v1/payments/reconciliation/${maDatVe}/refund`, {
        lyDo: 'Hoàn tiền đối soát thanh toán đến muộn',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payments-reconciliation'] }),
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Đối soát thanh toán đến muộn (DOI_SOAT)</h2>
        <div className="divide-y text-sm">
          {(data?.doiSoatBookings ?? []).map((b: any) => (
            <div key={b.maDatVe} className="py-3 flex items-center justify-between">
              <div>
                <div className="font-semibold">{b.khachHang?.hoTen} ({b.khachHang?.soDienThoai})</div>
                <div className="text-xs text-slate-600">
                  Mã đơn: {b.maDatVe} | Số tiền: {Number(b.tongTien).toLocaleString('vi-VN')} đ
                </div>
              </div>
              <Button onClick={() => refundMutation.mutate(b.maDatVe)} disabled={refundMutation.isPending}>
                Hoàn tiền đối soát
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h3 className="font-semibold text-slate-900">Hoàn tiền lỗi / chờ xử lý</h3>
        <div className="divide-y text-sm">
          {(data?.pendingOrFailedRefunds ?? []).map((ht: any) => (
            <div key={ht.maHoanTien} className="py-2 flex justify-between">
              <div>{ht.loaiHoan} — {Number(ht.soTien).toLocaleString('vi-VN')} đ</div>
              <span className="text-xs font-semibold text-red-700">{ht.trangThai}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
