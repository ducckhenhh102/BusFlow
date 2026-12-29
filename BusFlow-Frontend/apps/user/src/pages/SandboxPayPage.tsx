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
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-sky-50 to-teal-50/70 border-b border-sky-100 text-slate-900 px-6 py-5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700">Môi trường thử nghiệm</span>
          <h1 className="text-lg font-bold mt-1 text-slate-900">Cổng thanh toán Sandbox</h1>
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
              <span className="font-bold text-sky-700">{Number(soTien).toLocaleString('vi-VN')} đ</span>
            </div>
          </div>
          <Button variant="primary" className="w-full py-2.5" onClick={() => navigate('/my-tickets')}>
            Xem vé của tôi →
          </Button>
        </div>
      </div>
    </div>
  );
}
