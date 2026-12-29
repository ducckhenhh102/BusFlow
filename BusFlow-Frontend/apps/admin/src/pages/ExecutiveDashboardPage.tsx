import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Package, Receipt, Ticket, TrendingUp } from 'lucide-react';
import { apiClient, Button, StatusBadge } from '@busflow/ui';

export function ExecutiveDashboardPage() {
  const { data: rev } = useQuery<any>({
    queryKey: ['analytics-revenue'],
    queryFn: async () => (await apiClient.get('/api/v1/analytics/revenue')).data,
  });

  const { data: ops } = useQuery<any>({
    queryKey: ['analytics-operations'],
    queryFn: async () => (await apiClient.get('/api/v1/analytics/operations')).data,
  });

  const exportCsv = async () => {
    const res = await apiClient.get('/api/v1/analytics/export', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'busflow-revenue-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Báo cáo Điều hành & Doanh thu Thuần
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Tổng hợp doanh thu vé thuần sau hoàn tiền, hàng ký gửi, phụ thu và hiệu suất lấp đầy.
          </p>
        </div>
        <Button variant="secondary" onClick={exportCsv}>
          <Download className="w-4 h-4" /> Xuất CSV
        </Button>
      </div>

      {rev && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Doanh thu vé thuần</span>
              <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Ticket className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-blue-700 mt-3 tabular-nums">
              {Number(rev.doanhThuVeThuan ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Hàng ký gửi</span>
              <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-3 tabular-nums">
              {Number(rev.doanhThuHangKyGui ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Phụ thu & Phạt</span>
              <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-3 tabular-nums">
              {Number(rev.doanhThuPhuThuPhat ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>

          <div className="bg-gradient-to-br from-slate-900 to-blue-950 text-white rounded-2xl p-5 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-300">Tổng doanh thu thuần</span>
              <span className="w-8 h-8 rounded-xl bg-white/10 text-orange-400 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-extrabold text-white mt-3 tabular-nums">
              {Number(rev.tongDoanhThuThuan ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
        </div>
      )}

      {ops && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/50">
            <h3 className="font-bold text-slate-900">KPI Lấp đầy & Đúng giờ theo chuyến</h3>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span>
                Lấp đầy TB: <strong className="text-blue-700">{ops.tyLeLapDayTrungBinh}%</strong>
              </span>
              <span>
                Đúng giờ:{' '}
                <strong className="text-slate-900">
                  {ops.tyLeDungGio !== null ? `${ops.tyLeDungGio}%` : 'Chưa đủ dữ liệu'}
                </strong>
              </span>
            </div>
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            {(ops.trips ?? []).map((t: any) => (
              <div key={t.maChuyen} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60">
                <div className="flex items-center gap-4 flex-1">
                  <div>
                    <span className="font-bold text-slate-900">{t.maTuyenCode}</span>{' '}
                    <span className="font-mono text-xs text-slate-500">({t.bienSo})</span>
                    <span className="text-slate-600 ml-2">— Lấp đầy {t.tyLeLapDay}%</span>
                  </div>
                  <div className="hidden md:block w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                      style={{ width: `${Math.min(100, Number(t.tyLeLapDay || 0))}%` }}
                    />
                  </div>
                </div>
                <StatusBadge
                  label={
                    t.chiSoDungGio === 'CHUA_DU_LIEU'
                      ? 'Chưa đủ dữ liệu'
                      : t.chiSoDungGio === 'DUNG_GIO'
                        ? 'Đúng giờ'
                        : 'Trễ'
                  }
                  tone={
                    t.chiSoDungGio === 'DUNG_GIO'
                      ? 'success'
                      : t.chiSoDungGio === 'TRE'
                        ? 'danger'
                        : 'neutral'
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
