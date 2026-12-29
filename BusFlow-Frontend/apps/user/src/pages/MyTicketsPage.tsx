import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, StatusBadge, formatVietnamDateTime, useAuth } from '@busflow/ui';

function getTicketStatusMeta(status?: string): { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } {
  switch (status) {
    case 'HIEU_LUC':
      return { label: 'Hiệu lực', tone: 'success' };
    case 'DA_SU_DUNG':
      return { label: 'Đã sử dụng', tone: 'neutral' };
    case 'DA_HUY':
      return { label: 'Đã hủy', tone: 'danger' };
    case 'DA_DOI':
      return { label: 'Đã đổi vé', tone: 'warning' };
    default:
      return { label: status || 'Hiệu lực', tone: 'success' };
  }
}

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vé điện tử của tôi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Xuất trình mã QR khi lên xe hoặc thao tác đổi chuyến, hủy vé trực tuyến.
          </p>
        </div>
        {user && tickets.length > 0 && (
          <Link
            to="/cancel-reschedule"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-xs font-semibold text-slate-700 hover:text-sky-700 transition-colors"
          >
            Trung tâm Đổi / Hủy vé
          </Link>
        )}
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
          {tickets.map((t) => {
            const statusMeta = getTicketStatusMeta(t.trangThai);
            const isActive = t.trangThai === 'HIEU_LUC';
            const chuyen = t.chiTiet?.datVe?.chuyen;
            const tuyen = chuyen?.tuyen;
            return (
              <div
                key={t.maVe}
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col sm:flex-row shadow-xs"
              >
                <div className="bg-sky-50 text-sky-900 p-5 sm:w-40 flex flex-col justify-between border-b sm:border-b-0 sm:border-r border-sky-100 shrink-0">
                  <div>
                    <div className="text-xs font-medium text-sky-700">Số ghế</div>
                    <div className="text-3xl font-bold mt-0.5">{t.chiTiet?.ghe?.soGhe}</div>
                  </div>
                  <div className="space-y-0.5 mt-4">
                    <div className="text-xs font-bold text-sky-700">{tuyen?.maTuyenCode}</div>
                    {chuyen?.xe?.bienSo && (
                      <div className="text-[11px] font-mono text-slate-500">{chuyen.xe.bienSo}</div>
                    )}
                  </div>
                </div>
                <div className="flex-1 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-bold text-slate-900">
                        {tuyen ? `${tuyen.benDi} → ${tuyen.benDen}` : `Ghế ${t.chiTiet?.ghe?.soGhe}`}
                      </span>
                      <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                    </div>
                    {t.chiTiet?.tramLen && t.chiTiet?.tramXuong && (
                      <div className="text-xs text-slate-600">
                        Đón/Trả: <strong className="text-slate-800">{t.chiTiet.tramLen.tenTram}</strong> →{' '}
                        <strong className="text-slate-800">{t.chiTiet.tramXuong.tenTram}</strong>
                      </div>
                    )}
                    <div className="text-xs text-slate-600">
                      Khởi hành:{' '}
                      <strong className="text-slate-900">
                        {chuyen?.gioKhoiHanh ? formatVietnamDateTime(chuyen.gioKhoiHanh) : ''}
                      </strong>
                    </div>
                    <div className="font-mono text-xs bg-slate-50 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-lg inline-block break-all max-w-full">
                      {t.maQr}
                    </div>
                  </div>

                  <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
                    <Button variant="secondary" onClick={() => downloadPdf(t.maVe)} className="text-xs py-2">
                      Tải vé PDF
                    </Button>
                    {isActive && (
                      <>
                        <Link
                          to={`/cancel-reschedule?maVe=${encodeURIComponent(t.maVe)}&mode=reschedule`}
                          className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold transition-colors"
                        >
                          Đổi chuyến / ghế
                        </Link>
                        <Link
                          to={`/cancel-reschedule?maVe=${encodeURIComponent(t.maVe)}&mode=cancel`}
                          className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors"
                        >
                          Hủy vé
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
