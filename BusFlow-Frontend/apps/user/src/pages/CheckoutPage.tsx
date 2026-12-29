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
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden">
        <div className="bg-[#14171F] text-white px-6 py-5 border-b border-[#B58A4A]/30">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF6A]">Thanh toán</div>
          <h1 className="font-serif text-2xl font-semibold mt-1">Thanh toán đơn đặt vé</h1>
          <div className="text-xs font-mono text-stone-400 mt-1">Mã đơn: {maDatVe}</div>
        </div>
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-stone-500">
              Phương thức thanh toán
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
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    phuongThuc === m.id
                      ? 'border-[#B58A4A] bg-[#FAF6EE]'
                      : 'border-[#E6E2D8] hover:border-stone-400 bg-white'
                  }`}
                >
                  <div className="font-semibold text-sm text-[#14171F]">{m.title}</div>
                  <div className="text-xs text-stone-500 mt-0.5">{m.sub}</div>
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
            {checkoutMutation.isPending ? 'Đang chuyển trang...' : 'Thanh toán ngay'}
          </Button>
        </div>
      </div>
    </div>
  );
}
