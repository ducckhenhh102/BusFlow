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
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="border-b border-[#E6E2D8] pb-4">
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9A7136] mb-1">
          Thẻ lên xe điện tử
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#14171F]">Vé điện tử của tôi</h1>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-10 text-center text-sm text-stone-500">
          Đang tải danh sách vé...
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E6E2D8] p-12 text-center space-y-2">
          <div className="font-serif text-lg font-semibold text-[#14171F]">Chưa có vé nào</div>
          <p className="text-sm text-stone-500">Đăng nhập tài khoản hành khách để xem và tải vé điện tử của quý khách.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <div
              key={t.maVe}
              className="bg-white rounded-xl border border-[#E6E2D8] overflow-hidden flex flex-col sm:flex-row"
            >
              <div className="bg-[#14171F] text-white p-5 sm:w-44 flex flex-col justify-between border-b sm:border-b-0 sm:border-r border-[#B58A4A]/30">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#D4AF6A]">Vị trí ghế</div>
                  <div className="font-serif text-3xl font-bold mt-1">{t.chiTiet?.ghe?.soGhe}</div>
                </div>
                <div className="text-xs font-medium text-stone-300 mt-4">
                  {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
                </div>
              </div>
              <div className="flex-1 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-[#14171F]">
                      Ghế {t.chiTiet?.ghe?.soGhe} — {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
                    </span>
                    <StatusBadge
                      label={t.trangThai || 'HIEU_LUC'}
                      tone={t.trangThai === 'DA_HUY' ? 'danger' : 'success'}
                    />
                  </div>
                  <div className="text-xs text-stone-600">
                    Khởi hành:{' '}
                    <strong className="text-[#14171F]">
                      {t.chiTiet?.datVe?.chuyen?.gioKhoiHanh ? formatVietnamDateTime(t.chiTiet.datVe.chuyen.gioKhoiHanh) : ''}
                    </strong>
                  </div>
                  <div className="font-mono text-xs bg-[#FAF9F6] text-stone-700 border border-[#E6E2D8] px-3 py-1.5 rounded inline-block break-all">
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
