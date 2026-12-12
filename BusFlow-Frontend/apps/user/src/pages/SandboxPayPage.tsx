import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@busflow/ui';

export function SandboxPayPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const maDatVe = searchParams.get('maDatVe') || '';
  const maGiaoDich = searchParams.get('maGiaoDich') || '';
  const soTien = searchParams.get('soTien') || '0';

  return (
    <div className="max-w-md mx-auto p-6 bg-white rounded-xl border mt-8 space-y-4">
      <h1 className="text-lg font-bold text-slate-900">Cổng thanh toán Sandbox</h1>
      <div className="text-sm text-slate-700 space-y-1">
        <div>Mã đơn: {maDatVe}</div>
        <div>Mã giao dịch: {maGiaoDich}</div>
        <div>Số tiền: {Number(soTien).toLocaleString('vi-VN')} đ</div>
      </div>
      <Button onClick={() => navigate('/my-tickets')}>Xem vé của tôi</Button>
    </div>
  );
}
