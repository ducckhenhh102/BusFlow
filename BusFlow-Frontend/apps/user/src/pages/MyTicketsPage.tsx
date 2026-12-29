import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, StatusBadge, formatVietnamDateTime, useAuth } from '@busflow/ui';

export function MyTicketsPage() {
  const { user, loading: authLoading } = useAuth();
  const { data: tickets = [], isLoading } = useQuery<any[]>({
    queryKey: ['my-tickets', user?.maNguoiDung],
    enabled: Boolean(user),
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

      {authLoading || (user && isLoading) ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
          Đang tải danh sách vé...
        </div>
      ) : !user ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-4">
          <div className="space-y-1.5">
            <div className="text-base font-bold text-slate-900">Bạn chưa đăng nhập</div>
            <p className="text-sm text-slate-500">
              Đăng nhập tài khoản hành khách để xem lịch sử đặt vé và tải vé điện tử QR của bạn.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <Link
              to="/login"
              className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors"
            >
              Đăng nhập
            </Link>
            <Link
              to="/register"
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-semibold transition-colors"
            >
              Đăng ký tài khoản
            </Link>
          </div>
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-4">
          <div className="space-y-1.5">
            <div className="text-base font-bold text-slate-900">Bạn chưa có vé nào</div>
            <p className="text-sm text-slate-500">
              Hãy tìm chuyến xe phù hợp và đặt vé để nhận vé điện tử QR ngay tại đây.
            </p>
          </div>
          <div>
            <Link
              to="/"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-colors"
            >
              Tìm chuyến &amp; đặt vé ngay
            </Link>
          </div>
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
