import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient, Button } from '@busflow/ui';

export function CheckoutPage() {
  const { maDatVe = '' } = useParams();
  const navigate = useNavigate();
  const [phuongThuc, setPhuongThuc] = useState<'CHUYEN_KHOAN' | 'VI_DIEN_TU'>('CHUYEN_KHOAN');
  const [errorMsg, setErrorMsg] = useState('');

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/api/v1/payments/checkout', { maDatVe, phuongThuc });
      return res.data as { paymentUrl: string; maGiaoDich: string };
    },
    onSuccess: (data) => {
      navigate(data.paymentUrl);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể khởi tạo thanh toán'),
  });

  return (
    <div className="max-w-xl mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="bg-sky-50/80 border-b border-slate-200/70 px-6 py-5">
          <h1 className="text-xl font-bold text-slate-900">Thanh toán đơn đặt vé</h1>
          <div className="text-xs font-mono text-slate-500 mt-1">Mã đơn: {maDatVe}</div>
        </div>
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-600">
              Chọn phương thức thanh toán
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'CHUYEN_KHOAN', title: 'Chuyển khoản ngân hàng', sub: 'Mã VietQR 24/7' },
                { id: 'VI_DIEN_TU', title: 'Ví điện tử', sub: 'MoMo / ZaloPay / VNPay' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPhuongThuc(m.id as 'CHUYEN_KHOAN' | 'VI_DIEN_TU')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    phuongThuc === m.id
                      ? 'border-sky-500 bg-sky-50/60'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="font-semibold text-sm text-slate-900">{m.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{m.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="primary"
            className="w-full py-3"
            onClick={() => checkoutMutation.mutate()}
            disabled={checkoutMutation.isPending}
          >
            {checkoutMutation.isPending ? 'Đang chuyển trang...' : 'Thanh toán ngay'}
          </Button>
        </div>
      </div>
    </div>
  );
}
