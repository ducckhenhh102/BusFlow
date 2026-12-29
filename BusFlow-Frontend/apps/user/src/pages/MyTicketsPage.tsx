import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, Button, StatusBadge, formatVietnamDateTime } from '@busflow/ui';

export function MyTicketsPage() {
  const { data: tickets = [], isLoading } = useQuery<any[]>({
    queryKey: ['my-tickets'],
    queryFn: async () => (await apiClient.get('/api/v1/tickets/my')).data,
  });

  const downloadPdf = async (maVe: string) => {
    const res = await apiClient.get(`/api/v1/tickets/${maVe}/pdf`);
    if (res.data?.url) {
      window.open(res.data.url, '_blank', 'noopener');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Vé điện tử của tôi</h1>
        <p className="text-sm text-slate-500 mt-0.5">Xuất trình mã QR khi lên xe để tài xế soát vé nhanh chóng.</p>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
          Đang tải danh sách vé...
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-2">
          <div className="text-base font-semibold text-slate-800">Chưa có vé nào</div>
          <p className="text-sm text-slate-500">Đăng nhập tài khoản hành khách để xem và tải vé điện tử của bạn.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <div
              key={t.maVe}
              className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col sm:flex-row shadow-xs"
            >
              <div className="bg-sky-50 text-sky-900 p-5 sm:w-40 flex flex-col justify-between border-b sm:border-b-0 sm:border-r border-sky-100">
                <div>
                  <div className="text-xs font-medium text-sky-700">Số ghế</div>
                  <div className="text-3xl font-bold mt-0.5">{t.chiTiet?.ghe?.soGhe}</div>
                </div>
                <div className="text-xs font-semibold text-sky-700 mt-4">
                  {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
                </div>
              </div>
              <div className="flex-1 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-slate-900">
                      Ghế {t.chiTiet?.ghe?.soGhe} — {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
                    </span>
                    <StatusBadge
                      label={t.trangThai || 'HIEU_LUC'}
                      tone={t.trangThai === 'DA_HUY' ? 'danger' : 'success'}
                    />
                  </div>
                  <div className="text-xs text-slate-600">
                    Khởi hành:{' '}
                    <strong className="text-slate-900">
                      {t.chiTiet?.datVe?.chuyen?.gioKhoiHanh ? formatVietnamDateTime(t.chiTiet.datVe.chuyen.gioKhoiHanh) : ''}
                    </strong>
                  </div>
                  <div className="font-mono text-xs bg-slate-50 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-lg inline-block break-all">
                    {t.maQr}
                  </div>
                </div>
                <Button variant="secondary" onClick={() => downloadPdf(t.maVe)}>
                  Tải vé PDF
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
