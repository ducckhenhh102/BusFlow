import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';

export function MyTicketsPage() {
  const { data: tickets = [] } = useQuery<any[]>({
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
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Vé điện tử của tôi</h1>
      {tickets.map((t) => (
        <div key={t.maVe} className="bg-white rounded-xl border p-4 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">
              Ghế {t.chiTiet?.ghe?.soGhe} — {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode}
            </div>
            <div className="text-xs text-slate-600">
              Khởi hành: {t.chiTiet?.datVe?.chuyen?.gioKhoiHanh ? formatVietnamDateTime(t.chiTiet.datVe.chuyen.gioKhoiHanh) : ''}
            </div>
            <div className="font-mono text-xs bg-slate-100 px-2 py-1 rounded inline-block">{t.maQr}</div>
          </div>
          <Button variant="secondary" onClick={() => downloadPdf(t.maVe)}>
            Tải PDF
          </Button>
        </div>
      ))}
    </div>
  );
}
