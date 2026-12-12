import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient, Button, formatVietnamDateTime } from '@busflow/ui';

interface ScanResult {
  ketQua: 'HOP_LE' | 'DA_SU_DUNG' | 'SAI_CHUYEN' | 'CHUA_THANH_TOAN' | 'DA_HUY' | 'KHONG_HOP_LE';
  message?: string;
  ve?: {
    maVe?: string;
    soGhe?: string;
    hoTen?: string;
    tramLen?: string;
    tramXuong?: string;
    daQuetLuc?: string | null;
  };
}

export function DriverPwaScannerPage() {
  const [selectedTripId, setSelectedTripId] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [offlineError, setOfflineError] = useState('');

  const { data: trips = [] } = useQuery<any[]>({
    queryKey: ['driver-my-trips'],
    queryFn: async () => (await apiClient.get('/api/v1/boarding/my-trips')).data,
  });

  const activeTripId = selectedTripId || trips[0]?.maChuyen || '';

  const { data: manifest, refetch: refetchManifest } = useQuery<any>({
    queryKey: ['boarding-manifest', activeTripId],
    enabled: Boolean(activeTripId),
    queryFn: async () => (await apiClient.get(`/api/v1/boarding/trips/${activeTripId}/manifest`)).data,
  });

  const scanMutation = useMutation({
    mutationFn: async (maQR: string) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('OFFLINE');
      }
      const res = await apiClient.post(`/api/v1/boarding/trips/${activeTripId}/scan`, { maQR });
      return res.data as ScanResult;
    },
    onSuccess: (res) => {
      setOfflineError('');
      setScanResult(res);
      setQrInput('');
      refetchManifest();
    },
    onError: (err: any) => {
      if (err?.message === 'OFFLINE' || !err?.response) {
        setOfflineError('Mất kết nối mạng — không thể soát vé offline');
        return;
      }
      setOfflineError(err?.response?.data?.message || 'Không thể soát vé');
    },
  });

  const departMutation = useMutation({
    mutationFn: async () => apiClient.post(`/api/v1/boarding/trips/${activeTripId}/depart`),
    onSuccess: () => refetchManifest(),
  });

  const completeMutation = useMutation({
    mutationFn: async () => apiClient.post(`/api/v1/boarding/trips/${activeTripId}/complete`),
    onSuccess: () => refetchManifest(),
  });

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = qrInput.trim();
    if (!code || !activeTripId) return;
    scanMutation.mutate(code);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="bg-white rounded-xl border p-4 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Soát vé QR (Driver PWA — Online Only)</h2>
        <select
          aria-label="Chọn chuyến xe"
          className="w-full border rounded px-3 py-2 text-sm"
          value={activeTripId}
          onChange={(e) => setSelectedTripId(e.target.value)}
        >
          {trips.map((t) => (
            <option key={t.maChuyen} value={t.maChuyen}>
              {t.tuyen?.maTuyenCode || t.maChuyen} — {t.gioKhoiHanh ? formatVietnamDateTime(t.gioKhoiHanh) : ''} ({t.trangThai})
            </option>
          ))}
        </select>

        <form onSubmit={handleScanSubmit} className="flex gap-2">
          <input
            aria-label="Mã QR vé"
            placeholder="Quét hoặc nhập mã QR (BF....)"
            className="flex-1 border rounded px-3 py-2 text-sm font-mono"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          />
          <Button type="submit" disabled={!activeTripId || scanMutation.isPending}>
            Soát vé
          </Button>
        </form>

        {offlineError && (
          <div role="alert" className="p-3 rounded-lg bg-red-100 border border-red-300 text-red-800 text-sm font-semibold">
            {offlineError}
          </div>
        )}

        {scanResult && (
          <div
            role="status"
            className={`p-4 rounded-lg border text-sm ${
              scanResult.ketQua === 'HOP_LE'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-900'
            }`}
          >
            <div className="font-bold text-base">
              {scanResult.ketQua === 'HOP_LE'
                ? 'Vé hợp lệ'
                : scanResult.ketQua === 'DA_SU_DUNG'
                  ? 'Vé đã được sử dụng'
                  : scanResult.ketQua === 'SAI_CHUYEN'
                    ? 'Sai chuyến xe'
                    : scanResult.ketQua === 'DA_HUY'
                      ? 'Vé đã bị hủy / đã đổi'
                      : 'Mã QR không hợp lệ'}
            </div>
            {scanResult.ve && (
              <div className="mt-1 space-y-0.5 text-xs">
                {scanResult.ve.soGhe && <div>Ghế: <strong>{scanResult.ve.soGhe}</strong></div>}
                {scanResult.ve.hoTen && <div>Hành khách: {scanResult.ve.hoTen}</div>}
                {scanResult.ve.tramLen && <div>Đón/Trả: {scanResult.ve.tramLen} → {scanResult.ve.tramXuong}</div>}
                {scanResult.ve.daQuetLuc && <div>Đã quét lúc: {formatVietnamDateTime(scanResult.ve.daQuetLuc)}</div>}
              </div>
            )}
          </div>
        )}

        {activeTripId && (
          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => departMutation.mutate()} disabled={departMutation.isPending}>
              Bắt đầu khởi hành
            </Button>
            <Button variant="secondary" onClick={() => completeMutation.mutate()} disabled={completeMutation.isPending}>
              Hoàn thành chuyến
            </Button>
          </div>
        )}
      </div>

      {manifest && (
        <div className="bg-white rounded-xl border p-4 space-y-2">
          <div className="font-semibold text-slate-900 text-sm">
            Danh sách hành khách ({manifest.daLenXe}/{manifest.tongHanhKhach} đã lên xe)
          </div>
          <div className="divide-y text-xs">
            {(manifest.passengers ?? []).map((p: any, idx: number) => (
              <div key={p.maVe || idx} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-bold">{p.soGhe}</span> — {p.hoTen} ({p.tramLen} → {p.tramXuong})
                </div>
                <span className={p.trangThai === 'DA_LEN_XE' ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {p.trangThai}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
