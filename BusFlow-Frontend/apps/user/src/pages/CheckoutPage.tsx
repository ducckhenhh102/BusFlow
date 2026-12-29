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
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 to-blue-900 text-white px-6 py-5">
          <div className="text-xs font-semibold text-sky-300 uppercase tracking-wider">Bước cuối cùng</div>
          <h1 className="text-xl font-extrabold mt-1">Thanh toán đơn đặt vé</h1>
          <div className="text-xs font-mono text-slate-300 mt-1">Mã đơn: {maDatVe}</div>
        </div>
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Chọn phương thức thanh toán
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'CHUYEN_KHOAN', title: 'Chuyển khoản / QR', sub: 'VietQR ngân hàng 24/7' },
                { id: 'VI_DIEN_TU', title: 'Ví điện tử', sub: 'MoMo / ZaloPay / VNPay' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPhuongThuc(m.id as 'CHUYEN_KHOAN' | 'VI_DIEN_TU')}
                  className={`p-4 rounded-xl border-2 text-left transition-all ${
                    phuongThuc === m.id
                      ? 'border-blue-600 bg-blue-50/60'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="font-bold text-sm text-slate-900">{m.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{m.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="accent"
            className="w-full py-3"
            onClick={() => checkoutMutation.mutate()}
            disabled={checkoutMutation.isPending}
          >
            {checkoutMutation.isPending ? 'Đang chuyển tới cổng thanh toán...' : 'Thanh toán ngay →'}
          </Button>
        </div>
      </div>
    </div>
  );
}
