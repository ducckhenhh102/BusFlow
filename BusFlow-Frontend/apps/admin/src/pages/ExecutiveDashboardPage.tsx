import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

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
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Báo cáo Điều hành & Doanh thu Thuần</h2>
        <Button variant="secondary" onClick={exportCsv}>Xuất CSV</Button>
      </div>

      {rev && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border p-4">
            <div className="text-xs text-slate-500">Doanh thu vé thuần</div>
            <div className="text-xl font-bold text-blue-700 mt-1">
              {Number(rev.doanhThuVeThuan ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
          <div className="bg-white rounded-xl border p-4">
            <div className="text-xs text-slate-500">Hàng ký gửi</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">
              {Number(rev.doanhThuHangKyGui ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
          <div className="bg-white rounded-xl border p-4">
            <div className="text-xs text-slate-500">Phụ thu & Phạt</div>
            <div className="text-xl font-bold text-amber-700 mt-1">
              {Number(rev.doanhThuPhuThuPhat ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
          <div className="bg-white rounded-xl border p-4">
            <div className="text-xs text-slate-500">Tổng doanh thu thuần</div>
            <div className="text-xl font-bold text-slate-900 mt-1">
              {Number(rev.tongDoanhThuThuan ?? 0).toLocaleString('vi-VN')} đ
            </div>
          </div>
        </div>
      )}

      {rev && <div className="rounded-xl bg-white border p-4 flex gap-6 flex-wrap text-sm">
        <span>Chi phí vận hành đã ghi: <strong>{Number(rev.chiPhiVanHanh ?? 0).toLocaleString('vi-VN')} đ</strong></span>
        <span>Sau chi phí trực tiếp: <strong>{Number(rev.sauChiPhiTrucTiep ?? 0).toLocaleString('vi-VN')} đ</strong></span>
      </div>}
      {ops && (
        <div className="bg-white rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">KPI Lấp đầy & Đúng giờ</h3>
            <div className="text-xs text-slate-600">
              Lấp đầy TB: <strong>{ops.tyLeLapDayTrungBinh == null ? 'Không áp dụng' : ops.tyLeLapDayTrungBinh + '%'}</strong> | Xuất bến đúng giờ (≤ 5 phút): {ops.tyLeXuatBenDungGio == null ? '—' : ops.tyLeXuatBenDungGio + '%'} | Đến đúng giờ:{' '}
              <strong>{ops.tyLeDungGio !== null ? `${ops.tyLeDungGio}%` : 'Chưa đủ dữ liệu'}</strong>
            </div>
          </div>
          {ops.missingDistanceCount > 0 && <p className="text-amber-800">{ops.missingDistanceCount} chuyến thiếu dữ liệu ghế hoặc cự ly, đã loại khỏi tỷ lệ chung.</p>}
          <div className="divide-y text-sm">
            {(ops.trips ?? []).map((t: any) => (
              <div key={t.maChuyen} className="py-2 flex items-center justify-between gap-4">
                <div>
                  <span className="font-semibold">{t.maTuyenCode}</span> ({t.bienSo}) — Lấp đầy {t.tyLeLapDay == null ? 'Không áp dụng' : t.tyLeLapDay + '%'}
                  {t.load && <details className="text-xs text-slate-600 mt-1">
                    <summary className="cursor-pointer text-blue-700">{t.load.passengerKm.toLocaleString('vi-VN')} khách-km / {t.load.seatKm.toLocaleString('vi-VN')} ghế-km</summary>
                    {t.load.segments.map((s:any)=><div key={s.from} className="flex items-center gap-3 py-1">
                      Trạm {s.from} → {s.to} ({s.km.toFixed(2)} km)
                      <progress value={s.percent} max={100} aria-label="Tỷ lệ lấp đầy" />
                      {s.sold}/{t.totalSeats} ghế · {s.percent}%
                    </div>)}
                  </details>}
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium ${
                    t.chiSoDungGio === 'DUNG_GIO'
                      ? 'bg-emerald-100 text-emerald-800'
                      : t.chiSoDungGio === 'TRE'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {t.chiSoDungGio === 'CHUA_DU_LIEU'
                    ? 'Chưa đủ dữ liệu'
                    : t.chiSoDungGio === 'DUNG_GIO'
                      ? 'Đúng giờ'
                      : 'Trễ'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
