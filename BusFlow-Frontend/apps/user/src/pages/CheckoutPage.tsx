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
    <div className="max-w-lg mx-auto p-4 bg-white rounded-xl border space-y-4 mt-6">
      <h1 className="text-xl font-bold text-slate-900">Thanh toán đơn đặt vé</h1>
      <div className="text-sm text-slate-600">Mã đặt vé: {maDatVe}</div>
      {errorMsg && <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{errorMsg}</div>}
      <div className="space-y-2">
        <label className="block text-sm font-medium text-slate-700">Phương thức thanh toán</label>
        <select
          className="w-full border rounded px-3 py-2 text-sm"
          value={phuongThuc}
          onChange={(e) => setPhuongThuc(e.target.value as 'CHUYEN_KHOAN' | 'VI_DIEN_TU')}
        >
          <option value="CHUYEN_KHOAN">Chuyển khoản / QR Ngân hàng</option>
          <option value="VI_DIEN_TU">Ví điện tử</option>
        </select>
      </div>
      <Button onClick={() => checkoutMutation.mutate()} disabled={checkoutMutation.isPending}>
        Thanh toán ngay
      </Button>
    </div>
  );
}
