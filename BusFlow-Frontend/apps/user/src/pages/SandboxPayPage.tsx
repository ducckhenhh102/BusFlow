import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient, Button } from '@busflow/ui';

export function SandboxPayPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const maDatVe = searchParams.get('maDatVe') || '';
  const maGiaoDich = searchParams.get('maGiaoDich') || '';
  const soTien = searchParams.get('soTien') || '0';
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const confirmMutation = useMutation({
    mutationFn: async (trangThai: 'THANH_CONG' | 'THAT_BAI') => {
      const res = await apiClient.post('/api/v1/payments/sandbox/confirm', {
        maDatVe,
        maGiaoDich,
        trangThai,
      });
      return res.data;
    },
    onSuccess: (data, trangThai) => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['my-tickets'] });
      if (trangThai === 'THANH_CONG') {
        if (data?.status === 'LATE_PAYMENT_DOI_SOAT') {
          setStatusMsg('Đơn đã hết hạn giữ chỗ trước khi thanh toán. Giao dịch đã được chuyển kế toán đối soát hoàn tiền.');
          return;
        }
        setStatusMsg('Thanh toán thành công! Đang chuyển tới Vé của tôi...');
        setTimeout(() => navigate('/my-tickets'), 500);
      } else {
        setStatusMsg('Đã ghi nhận thanh toán thất bại (mô phỏng). Ghế sẽ không được phát hành vé.');
      }
    },
    onError: (err: any) => {
      setStatusMsg('');
      setErrorMsg(err?.response?.data?.message || 'Không thể xác nhận thanh toán Sandbox.');
    },
  });

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-sky-50 to-teal-50/70 border-b border-sky-100 text-slate-900 px-6 py-5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">
            Môi trường thử nghiệm
          </span>
          <h1 className="text-lg font-bold mt-1 text-slate-900">Cổng thanh toán Sandbox</h1>
          <p className="text-xs text-slate-500 mt-1">
            Bấm xác nhận bên dưới để hoàn tất thanh toán và phát hành vé điện tử QR.
          </p>
        </div>
        <div className="p-6 space-y-4">
          <div className="space-y-2 text-sm bg-slate-50/80 rounded-xl p-4 border border-slate-200/70">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Mã đơn</span>
              <span className="font-mono text-xs font-semibold text-slate-800 truncate">{maDatVe}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Mã giao dịch</span>
              <span className="font-mono text-xs font-semibold text-slate-800 truncate">{maGiaoDich}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200/70">
              <span className="font-semibold text-slate-700">Số tiền</span>
              <span className="font-bold text-orange-600">{Number(soTien).toLocaleString('vi-VN')} đ</span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
              {statusMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <Button
              variant="primary"
              className="w-full py-2.5 bg-orange-500 hover:bg-orange-600"
              onClick={() => confirmMutation.mutate('THANH_CONG')}
              disabled={!maDatVe || confirmMutation.isPending}
            >
              {confirmMutation.isPending ? 'Đang xử lý thanh toán...' : 'Xác nhận thanh toán & nhận vé QR'}
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                className="w-full py-2 text-xs"
                onClick={() => confirmMutation.mutate('THAT_BAI')}
                disabled={!maDatVe || confirmMutation.isPending}
              >
                Mô phỏng thất bại
              </Button>
              <Button
                variant="secondary"
                className="w-full py-2 text-xs"
                onClick={() => navigate('/my-tickets')}
              >
                Xem vé của tôi →
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
