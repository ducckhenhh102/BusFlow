import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CameraOff, CheckCircle2, QrCode, XCircle } from 'lucide-react';
import jsQR from 'jsqr';
import { apiClient, Button, Modal, StatusBadge, formatVietnamDateTime } from '@busflow/ui';
import { RouteFilterBar } from '../components/RouteFilterBar';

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
    maChuyenVe?: string;
    maTuyenCode?: string | null;
    gioKhoiHanh?: string | null;
  };
}

export function DriverPwaScannerPage() {
  const qc = useQueryClient();
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [selectedTripId, setSelectedTripId] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [offlineError, setOfflineError] = useState('');
  const [confirmTripAction, setConfirmTripAction] = useState<'depart' | 'complete' | null>(null);

  // Camera scanner state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const { data: trips = [] } = useQuery<any[]>({
    queryKey: ['driver-my-trips'],
    queryFn: async () => (await apiClient.get('/api/v1/boarding/my-trips')).data,
  });

  const routeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    trips.forEach((t) => {
      const code = t.tuyen?.maTuyenCode;
      if (code) map[code] = (map[code] ?? 0) + 1;
    });
    return map;
  }, [trips]);

  const routeCodes = useMemo(() => Object.keys(routeCounts).sort(), [routeCounts]);

  const filteredTrips = useMemo(
    () => (routeFilter === 'ALL' ? trips : trips.filter((t) => t.tuyen?.maTuyenCode === routeFilter)),
    [trips, routeFilter],
  );

  const activeTripId =
    filteredTrips.some((t) => t.maChuyen === selectedTripId)
      ? selectedTripId
      : filteredTrips[0]?.maChuyen || '';
  const activeTrip = filteredTrips.find((t) => t.maChuyen === activeTripId);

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

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    if (!activeTripId) {
      setCameraError('Vui lòng chọn chuyến xe trước khi mở camera.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ camera (cần truy cập qua HTTPS hoặc localhost).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);

      // Attach stream after video element renders
      setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => undefined);

        timerRef.current = window.setInterval(() => {
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

          canvas.width = v.videoWidth;
          canvas.height = v.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (decoded?.data) {
            const code = decoded.data.trim();
            const now = Date.now();
            if (code && (code !== lastScannedRef.current.code || now - lastScannedRef.current.at > 3000)) {
              lastScannedRef.current = { code, at: now };
              setQrInput(code);
              stopCamera();
              scanMutation.mutate(code);
            }
          }
        }, 220);
      }, 60);
    } catch (err: any) {
      stopCamera();
      if (err?.name === 'NotAllowedError') {
        setCameraError('Bạn đã từ chối quyền truy cập Camera. Vui lòng cho phép quyền Camera trên trình duyệt.');
      } else if (err?.name === 'NotFoundError') {
        setCameraError('Không tìm thấy thiết bị Camera trên máy.');
      } else {
        setCameraError('Không thể mở Camera. Hãy đảm bảo trang đang mở bằng HTTPS hoặc localhost.');
      }
    }
  };

  const departMutation = useMutation({
    mutationFn: async () => apiClient.post(`/api/v1/boarding/trips/${activeTripId}/depart`),
    onSuccess: () => {
      setOfflineError('');
      setConfirmTripAction(null);
      qc.invalidateQueries({ queryKey: ['driver-my-trips'] });
      refetchManifest();
    },
    onError: (err: any) => {
      setConfirmTripAction(null);
      setOfflineError(err?.response?.data?.message || 'Không thể bắt đầu khởi hành chuyến xe');
    },
  });

  const completeMutation = useMutation({
    mutationFn: async () => apiClient.post(`/api/v1/boarding/trips/${activeTripId}/complete`),
    onSuccess: () => {
      setOfflineError('');
      setConfirmTripAction(null);
      qc.invalidateQueries({ queryKey: ['driver-my-trips'] });
      refetchManifest();
    },
    onError: (err: any) => {
      setConfirmTripAction(null);
      setOfflineError(err?.response?.data?.message || 'Không thể hoàn thành chuyến xe');
    },
  });

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = qrInput.trim();
    if (!code || !activeTripId) return;
    scanMutation.mutate(code);
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Soát vé QR (Driver PWA — Online Only)</h2>
              <p className="text-xs text-slate-500">Mở camera quét trực tiếp thẻ vé điện tử hoặc nhập mã QR</p>
            </div>
          </div>
        </div>

        <RouteFilterBar
          routeCodes={routeCodes}
          selected={routeFilter}
          onSelect={(code) => {
            setRouteFilter(code);
            setSelectedTripId('');
          }}
          counts={routeCounts}
          totalCount={trips.length}
        />

        <select
          aria-label="Chọn chuyến xe"
          className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
          value={activeTripId}
          onChange={(e) => setSelectedTripId(e.target.value)}
        >
          {filteredTrips.length === 0 ? (
            <option value="">Chưa có chuyến xe nào đang mở bán / sẵn sàng</option>
          ) : (
            filteredTrips.map((t) => (
              <option key={t.maChuyen} value={t.maChuyen}>
                {t.tuyen?.maTuyenCode || t.maChuyen} — {t.gioKhoiHanh ? formatVietnamDateTime(t.gioKhoiHanh) : ''} ({t.trangThai}
                {typeof t.soVeDaBan === 'number' ? ` • ${t.soVeDaBan} vé` : ''})
              </option>
            ))
          )}
        </select>

        {/* CAMERA QR SCANNER CONTROLS */}
        <div className="space-y-3">
          {!cameraOpen ? (
            <button
              type="button"
              onClick={startCamera}
              disabled={!activeTripId}
              className="w-full py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
            >
              <Camera className="w-4 h-4" />
              Mở Camera quét mã QR vé
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] border border-slate-200">
                <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                {/* Targeting viewfinder */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-48 h-48 rounded-2xl border-2 border-sky-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                </div>
                <div className="pointer-events-none absolute bottom-3 inset-x-0 text-center">
                  <span className="px-3 py-1 rounded-full bg-slate-900/75 text-white text-xs font-medium">
                    Đưa mã QR vé vào khung xanh để tự động soát vé
                  </span>
                </div>
              </div>
              <Button variant="secondary" className="w-full py-2 text-xs" onClick={stopCamera}>
                <CameraOff className="w-4 h-4" /> Tắt Camera
              </Button>
            </div>
          )}

          {cameraError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800">
              {cameraError}
            </div>
          )}
        </div>

        {/* MANUAL / HANDHELD SCANNER INPUT */}
        <form onSubmit={handleScanSubmit} className="flex gap-2">
          <input
            aria-label="Mã QR vé"
            placeholder="Quét hoặc dán mã QR (BF....)"
            className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          />
          <Button type="submit" disabled={!activeTripId || scanMutation.isPending}>
            Soát vé
          </Button>
        </form>

        {offlineError && (
          <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
            {offlineError}
          </div>
        )}

        {scanResult && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
              scanResult.ketQua === 'HOP_LE'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {scanResult.ketQua === 'HOP_LE' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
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
              {scanResult.ketQua === 'KHONG_HOP_LE' && (
                <div className="mt-1 text-xs text-rose-700">
                  Vui lòng quét mã QR hoặc dán đầy đủ chuỗi mã dạng <span className="font-mono">BF.&lt;mã vé&gt;.&lt;nonce&gt;.&lt;chữ ký&gt;</span>.
                </div>
              )}
              {scanResult.ve && (
                <div className="mt-1 space-y-0.5 text-xs">
                  {scanResult.ve.soGhe && <div>Ghế: <strong>{scanResult.ve.soGhe}</strong></div>}
                  {scanResult.ve.hoTen && <div>Hành khách: {scanResult.ve.hoTen}</div>}
                  {scanResult.ve.tramLen && <div>Đón/Trả: {scanResult.ve.tramLen} → {scanResult.ve.tramXuong}</div>}
                  {scanResult.ve.daQuetLuc && <div>Đã quét lúc: {formatVietnamDateTime(scanResult.ve.daQuetLuc)}</div>}
                  {scanResult.ketQua === 'SAI_CHUYEN' && scanResult.ve.maChuyenVe && (
                    <div className="pt-2 space-y-1.5">
                      <div className="font-semibold text-rose-800">
                        Vé này thuộc chuyến: {scanResult.ve.maTuyenCode || 'Chuyến khác'}
                        {scanResult.ve.gioKhoiHanh ? ` — ${formatVietnamDateTime(scanResult.ve.gioKhoiHanh)}` : ''}
                      </div>
                      {trips.some((t) => t.maChuyen === scanResult.ve?.maChuyenVe) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (scanResult.ve?.maChuyenVe) {
                              setRouteFilter(scanResult.ve.maTuyenCode || 'ALL');
                              setSelectedTripId(scanResult.ve.maChuyenVe);
                              setScanResult(null);
                            }
                          }}
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition-colors"
                        >
                          Chuyển sang đúng chuyến của vé này
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTripId && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <Button
              variant="secondary"
              onClick={() => setConfirmTripAction('depart')}
              disabled={departMutation.isPending || activeTrip?.trangThai === 'DANG_CHAY'}
            >
              Bắt đầu khởi hành
            </Button>
            <Button
              variant="secondary"
              onClick={() => setConfirmTripAction('complete')}
              disabled={completeMutation.isPending || activeTrip?.trangThai !== 'DANG_CHAY'}
            >
              Hoàn thành chuyến
            </Button>
          </div>
        )}
      </div>

      {manifest && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
            <div className="font-semibold text-slate-900 text-sm">
              Danh sách hành khách ({manifest.daLenXe}/{manifest.tongHanhKhach} đã lên xe)
            </div>
            <StatusBadge label={manifest.trangThai || 'MO_BAN'} tone="neutral" />
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {(manifest.passengers ?? []).length === 0 ? (
              <div className="px-5 py-6 text-center text-slate-500">Chưa có hành khách nào đặt vé trên chuyến này.</div>
            ) : (
              (manifest.passengers ?? []).map((p: any, idx: number) => (
                <div key={p.maVe || idx} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{p.soGhe}</span> — {p.hoTen}{' '}
                    <span className="text-slate-500">({p.tramLen} → {p.tramXuong})</span>
                  </div>
                  <StatusBadge
                    label={p.trangThai === 'DA_LEN_XE' ? 'Đã lên xe' : 'Chưa lên xe'}
                    tone={p.trangThai === 'DA_LEN_XE' ? 'success' : 'neutral'}
                  />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(confirmTripAction)}
        title={confirmTripAction === 'depart' ? 'Xác nhận bắt đầu khởi hành' : 'Xác nhận hoàn thành chuyến xe'}
        onClose={() => !departMutation.isPending && !completeMutation.isPending && setConfirmTripAction(null)}
      >
        {confirmTripAction && (
          <div className="space-y-4 text-sm">
            <div
              className={`p-3.5 rounded-xl border space-y-1.5 ${
                confirmTripAction === 'depart'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-sky-50 border-sky-200 text-sky-950'
              }`}
            >
              <div className="font-semibold">
                {confirmTripAction === 'depart'
                  ? 'Bạn có chắc chắn muốn chuyển chuyến xe này sang trạng thái Đang chạy?'
                  : 'Bạn có chắc chắn muốn xác nhận Hoàn thành chuyến xe này?'}
              </div>
              {activeTrip && (
                <div className="text-xs opacity-90">
                  Chuyến: <strong>{activeTrip.tuyen?.maTuyenCode || activeTrip.maChuyen}</strong>
                  {activeTrip.gioKhoiHanh ? ` — ${formatVietnamDateTime(activeTrip.gioKhoiHanh)}` : ''}
                </div>
              )}
              {manifest && (
                <div className="text-xs opacity-90">
                  Hành khách đã lên xe: <strong>{manifest.daLenXe}/{manifest.tongHanhKhach}</strong>
                </div>
              )}
              <p className="text-xs opacity-80 pt-0.5">
                {confirmTripAction === 'depart'
                  ? 'Hệ thống sẽ ghi nhận giờ xuất bến thực tế và cập nhật trạng thái chuyến sang DANG_CHAY.'
                  : 'Sau khi hoàn thành, chuyến xe sẽ đóng lại (HOAN_THANH), vé hành khách chuyển sang Đã sử dụng và không thể mở lại.'}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={departMutation.isPending || completeMutation.isPending}
                onClick={() => setConfirmTripAction(null)}
              >
                Hủy bỏ
              </Button>
              <Button
                variant="primary"
                disabled={departMutation.isPending || completeMutation.isPending}
                onClick={() => {
                  if (confirmTripAction === 'depart') departMutation.mutate();
                  else completeMutation.mutate();
                }}
              >
                {departMutation.isPending || completeMutation.isPending
                  ? 'Đang xử lý...'
                  : confirmTripAction === 'depart'
                    ? 'Xác nhận khởi hành'
                    : 'Xác nhận hoàn thành'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
