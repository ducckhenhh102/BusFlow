import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, RefreshCw } from 'lucide-react';
import { apiClient, Button, Modal, StatusBadge } from '@busflow/ui';

export function ReconciliationPage() {
  const qc = useQueryClient();
  const [confirmRefund, setConfirmRefund] = useState<any | null>(null);
  const { data } = useQuery<any>({
    queryKey: ['payments-reconciliation'],
    queryFn: async () => (await apiClient.get('/api/v1/payments/reconciliation')).data,
  });

  const refundMutation = useMutation({
    mutationFn: async (maDatVe: string) =>
      apiClient.post(`/api/v1/payments/reconciliation/${maDatVe}/refund`, {
        lyDo: 'Hoàn tiền đối soát thanh toán đến muộn',
      }),
    onSuccess: () => {
      setConfirmRefund(null);
      qc.invalidateQueries({ queryKey: ['payments-reconciliation'] });
    },
  });

  const doiSoatList = data?.doiSoatBookings ?? [];
  const refundList = data?.pendingOrFailedRefunds ?? [];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Đối soát thanh toán đến muộn (DOI_SOAT)</h2>
              <p className="text-xs text-slate-500">Các giao dịch phát sinh sau khi hết thời gian giữ ghế cần hoàn tiền</p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">{doiSoatList.length} đơn</span>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          {doiSoatList.length === 0 ? (
            <div className="px-6 py-10 text-center text-slate-500 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span>Không có đơn thanh toán đến muộn cần đối soát.</span>
            </div>
          ) : (
            doiSoatList.map((b: any) => (
              <div key={b.maDatVe} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-sky-50/30">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {b.khachHang?.hoTen} <span className="text-slate-500 font-normal">({b.khachHang?.soDienThoai})</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 break-all">
                    Mã đơn: <span className="font-mono text-slate-700">{b.maDatVe}</span> · Số tiền:{' '}
                    <strong className="text-sky-700">{Number(b.tongTien).toLocaleString('vi-VN')} đ</strong>
                  </div>
                </div>
                <Button className="shrink-0" onClick={() => setConfirmRefund(b)} disabled={refundMutation.isPending}>
                  Hoàn tiền đối soát
                </Button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Hoàn tiền lỗi / chờ xử lý</h3>
              <p className="text-xs text-slate-500">Theo dõi các lệnh hoàn tiền đang xử lý hoặc cần kiểm tra lại</p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">{refundList.length} giao dịch</span>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          {refundList.length === 0 ? (
            <div className="px-6 py-10 text-center text-slate-500 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span>Không có lệnh hoàn tiền lỗi hoặc chờ xử lý.</span>
            </div>
          ) : (
            refundList.map((ht: any) => (
              <div key={ht.maHoanTien} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium text-slate-800">
                  {ht.loaiHoan} — <strong className="text-slate-900">{Number(ht.soTien).toLocaleString('vi-VN')} đ</strong>
                </div>
                <StatusBadge
                  label={ht.trangThai}
                  tone={ht.trangThai === 'LOI' ? 'danger' : 'warning'}
                />
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        open={Boolean(confirmRefund)}
        title="Xác nhận hoàn tiền đối soát"
        onClose={() => !refundMutation.isPending && setConfirmRefund(null)}
      >
        {confirmRefund && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
              <div className="font-semibold">
                Xác nhận phát lệnh hoàn tiền{' '}
                <strong>{Number(confirmRefund.tongTien).toLocaleString('vi-VN')} đ</strong> cho khách hàng{' '}
                <strong>{confirmRefund.khachHang?.hoTen || 'Hành khách'}</strong>?
              </div>
              <div className="text-xs font-mono text-amber-800 break-all">Mã đơn: {confirmRefund.maDatVe}</div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={refundMutation.isPending} onClick={() => setConfirmRefund(null)}>
                Hủy bỏ
              </Button>
              <Button
                variant="primary"
                disabled={refundMutation.isPending}
                onClick={() => refundMutation.mutate(confirmRefund.maDatVe)}
              >
                {refundMutation.isPending ? 'Đang hoàn tiền...' : 'Xác nhận hoàn tiền'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
