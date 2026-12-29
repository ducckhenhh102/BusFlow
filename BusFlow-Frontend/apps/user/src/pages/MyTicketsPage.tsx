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
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Vé điện tử của tôi</h1>
        <p className="text-sm text-slate-500">Xuất trình mã QR khi lên xe để tài xế soát vé tức thì.</p>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border p-8 text-center text-sm text-slate-500">Đang tải danh sách vé...</div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-2">
          <div className="text-3xl">🎫</div>
          <div className="font-bold text-slate-900">Bạn chưa có vé nào</div>
          <p className="text-sm text-slate-500">Hãy đăng nhập tài khoản hành khách và đặt chuyến xe đầu tiên.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <div
              key={t.maVe}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col sm:flex-row"
            >
              <div className="bg-gradient-to-br from-blue-700 to-indigo-800 text-white p-5 sm:w-44 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">Số ghế</div>
                  <div className="text-3xl font-extrabold mt-0.5">{t.chiTiet?.ghe?.soGhe}</div>
                </div>
                <div className="text-xs font-bold text-sky-200 mt-4">
                  {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
                </div>
              </div>
              <div className="flex-1 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t sm:border-t-0 sm:border-l border-dashed border-slate-200">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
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
                  <div className="font-mono text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg inline-block break-all">
                    {t.maQr}
                  </div>
                </div>
                <Button variant="secondary" onClick={() => downloadPdf(t.maVe)}>
                  Tải PDF
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
