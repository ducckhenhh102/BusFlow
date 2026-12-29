import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient, Button, StatusBadge, formatVietnamDateTime, useAuth } from '@busflow/ui';

function offsetDate(days: number): string {
  return new Date(Date.now() + days * 24 * 3600 * 1000).toISOString().slice(0, 10);
}

export function CancelReschedulePage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = searchParams.get('mode') === 'reschedule' ? 'reschedule' : 'cancel';
  const [mode, setMode] = useState<'cancel' | 'reschedule'>(initialMode);
  const [maVe, setMaVe] = useState(searchParams.get('maVe') || '');
  const [lyDo, setLyDo] = useState('');

  // Reschedule state
  const [newDate, setNewDate] = useState(() => offsetDate(1));
  const [selectedTripId, setSelectedTripId] = useState('');
  const [selectedSeatId, setSelectedSeatId] = useState('');

  const [resultMsg, setResultMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [topUpUrl, setTopUpUrl] = useState('');

  const { data: myTickets = [] } = useQuery<any[]>({
    queryKey: ['my-tickets', user?.maNguoiDung],
    enabled: Boolean(user),
    queryFn: async () => (await apiClient.get('/api/v1/tickets/my')).data,
  });

  const activeTickets = useMemo(
    () =>
      myTickets.filter((t) => {
        const tripStatus = t.chiTiet?.datVe?.chuyen?.trangThai;
        return t.trangThai === 'HIEU_LUC' && tripStatus !== 'HOAN_THANH' && tripStatus !== 'DA_HUY';
      }),
    [myTickets],
  );

  useEffect(() => {
    if (!maVe && activeTickets.length > 0) {
      setMaVe(activeTickets[0].maVe);
    }
  }, [activeTickets, maVe]);

  const selectedTicket = useMemo(
    () => myTickets.find((t) => t.maVe === maVe) || null,
    [myTickets, maVe],
  );

  const fromStopId = selectedTicket?.chiTiet?.maTramLen || selectedTicket?.chiTiet?.tramLen?.maTram || '';
  const toStopId = selectedTicket?.chiTiet?.maTramXuong || selectedTicket?.chiTiet?.tramXuong?.maTram || '';

  const { data: candidateTrips = [], isFetching: loadingTrips } = useQuery<any[]>({
    queryKey: ['reschedule-trips', fromStopId, toStopId, newDate],
    enabled: mode === 'reschedule' && Boolean(fromStopId && toStopId && newDate),
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/trips/search', {
        params: { fromStopId, toStopId, date: newDate },
      });
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const { data: seatMapData, isFetching: loadingSeats } = useQuery<{ seats: any[] }>({
    queryKey: ['reschedule-seat-map', selectedTripId, fromStopId, toStopId],
    enabled: mode === 'reschedule' && Boolean(selectedTripId && fromStopId && toStopId),
    queryFn: async () => {
      const res = await apiClient.get(`/api/v1/trips/${selectedTripId}/seats`, {
        params: { fromStopId, toStopId },
      });
      return res.data;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/api/v1/after-sales/cancel', { maVe, lyDo: lyDo || undefined })).data,
    onSuccess: (res) => {
      setErrorMsg('');
      setTopUpUrl('');
      qc.invalidateQueries({ queryKey: ['my-tickets'] });
      if (res.requiresCskhApproval) {
        setResultMsg('Yêu cầu hủy ngoài khung thời gian chính sách (< 4 giờ trước giờ chạy) đã được gửi tới CSKH xét duyệt.');
        return;
      }
      const refundText = res.hoanTien
        ? ` | Hoàn tiền: ${Number(res.hoanTien.soTien || 0).toLocaleString('vi-VN')} đ (${res.hoanTien.trangThai})`
        : '';
      const feeText = res.yeuCau?.phiXuLy
        ? ` | Phí hủy: ${Number(res.yeuCau.phiXuLy).toLocaleString('vi-VN')} đ`
        : '';
      setResultMsg(`Hủy vé thành công! Trạng thái: ${res.yeuCau?.trangThai || 'HOAN_TAT'}${feeText}${refundText}`);
    },
    onError: (err: any) => {
      setResultMsg('');
      setErrorMsg(err?.response?.data?.message || 'Không thể hủy vé. Vui lòng kiểm tra điều kiện thời gian trước giờ chạy.');
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post('/api/v1/after-sales/reschedule', {
          maVe,
          maChuyenMoi: selectedTripId,
          maGheMoi: selectedSeatId,
          maTramLenMoi: fromStopId,
          maTramXuongMoi: toStopId,
          lyDo: lyDo || undefined,
        })
      ).data,
    onSuccess: (res) => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['my-tickets'] });
      const checkoutUrl = res?.topUpCheckoutUrl || (res?.topUpDatVeId ? `/checkout/${res.topUpDatVeId}` : '');
      if (checkoutUrl) {
        setTopUpUrl(checkoutUrl);
        const diffAmt = Number(res?.yeuCau?.chenhLechGia || 0);
        setResultMsg(
          `Chuyến mới có giá cao hơn. Vé cũ vẫn giữ hiệu lực cho tới khi bạn thanh toán phần chênh lệch ${diffAmt.toLocaleString('vi-VN')} đ trong vòng 10 phút.`,
        );
      } else {
        setTopUpUrl('');
        const refundNote = res?.hoanTien
          ? ` | Hoàn tiền chênh lệch: ${Number(res.hoanTien.soTien || 0).toLocaleString('vi-VN')} đ (${res.hoanTien.trangThai})`
          : '';
        setResultMsg(`Đổi vé thành công! Vé điện tử QR mới đã được cập nhật trong mục Vé của tôi.${refundNote}`);
      }
      setSelectedSeatId('');
    },
    onError: (err: any) => {
      setResultMsg('');
      setTopUpUrl('');
      setErrorMsg(err?.response?.data?.message || 'Không thể đổi vé. Vui lòng kiểm tra điều kiện đổi vé.');
    },
  });

  const seats = seatMapData?.seats ?? [];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hủy / Đổi vé trực tuyến</h1>
          <p className="text-sm text-slate-500 mt-1">
            Chính sách tự động: Trước ≥ 24h phí 10%, trước ≥ 4h phí 30%, đổi tối đa 1 lần/vé (khóa trước giờ chạy 4h).
          </p>
        </div>

        {!user && (
          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-xs sm:text-sm text-sky-900 flex items-center justify-between gap-3">
            <span>Vui lòng đăng nhập tài khoản đã đặt vé để chọn vé và thao tác hủy/đổi.</span>
            <Link to="/login" className="font-bold text-sky-700 hover:underline shrink-0">
              Đăng nhập →
            </Link>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/70">
          <button
            type="button"
            onClick={() => {
              setMode('cancel');
              setErrorMsg('');
              setResultMsg('');
            }}
            className={`px-2 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap rounded-lg transition-all ${
              mode === 'cancel' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hủy vé &amp; Hoàn tiền
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reschedule');
              setErrorMsg('');
              setResultMsg('');
            }}
            className={`px-2 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap rounded-lg transition-all ${
              mode === 'reschedule' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Đổi chuyến / ghế
          </button>
        </div>

        {/* Ticket Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-600">
            Chọn vé cần {mode === 'cancel' ? 'hủy' : 'đổi'}
          </label>
          {user && activeTickets.length > 0 ? (
            <select
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={maVe}
              onChange={(e) => {
                setMaVe(e.target.value);
                setSelectedTripId('');
                setSelectedSeatId('');
              }}
            >
              {activeTickets.map((t) => {
                const c = t.chiTiet?.datVe?.chuyen;
                return (
                  <option key={t.maVe} value={t.maVe}>
                    Ghế {t.chiTiet?.ghe?.soGhe} · {c?.tuyen?.maTuyenCode} ({c?.tuyen?.benDi} → {c?.tuyen?.benDen}) ·{' '}
                    {c?.gioKhoiHanh ? formatVietnamDateTime(c.gioKhoiHanh) : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="space-y-2">
              {user && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  Hiện bạn không có vé nào ở trạng thái Hiệu lực. Bạn có thể{' '}
                  <Link to="/" className="font-semibold text-sky-700 hover:underline">
                    đặt vé mới
                  </Link>{' '}
                  hoặc nhập mã vé thủ công bên dưới.
                </div>
              )}
              <input
                placeholder="Mã vé (UUID)"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={maVe}
                onChange={(e) => setMaVe(e.target.value)}
              />
            </div>
          )}

          {selectedTicket && (
            <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>
                  {selectedTicket.chiTiet?.datVe?.chuyen?.tuyen?.benDi} →{' '}
                  {selectedTicket.chiTiet?.datVe?.chuyen?.tuyen?.benDen}
                </strong>{' '}
                · Ghế <strong>{selectedTicket.chiTiet?.ghe?.soGhe}</strong> · Khởi hành:{' '}
                <strong>
                  {selectedTicket.chiTiet?.datVe?.chuyen?.gioKhoiHanh
                    ? formatVietnamDateTime(selectedTicket.chiTiet.datVe.chuyen.gioKhoiHanh)
                    : ''}
                </strong>
              </div>
              <StatusBadge label="Hiệu lực" tone="success" />
            </div>
          )}
        </div>

        {/* RESCHEDULE TRIP & SEAT PICKER */}
        {mode === 'reschedule' && selectedTicket && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Chọn ngày khởi hành mới</label>
                <input
                  type="date"
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  value={newDate}
                  onChange={(e) => {
                    setNewDate(e.target.value);
                    setSelectedTripId('');
                    setSelectedSeatId('');
                  }}
                />
              </div>
              <div className="flex gap-1.5">
                {[
                  { label: 'Hôm nay', val: offsetDate(0) },
                  { label: 'Ngày mai', val: offsetDate(1) },
                  { label: 'Ngày kia', val: offsetDate(2) },
                ].map((d) => (
                  <button
                    key={d.val}
                    type="button"
                    onClick={() => {
                      setNewDate(d.val);
                      setSelectedTripId('');
                      setSelectedSeatId('');
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      newDate === d.val
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600">
                Chọn chuyến xe mới ({loadingTrips ? 'đang tải...' : `${candidateTrips.length} chuyến`})
              </div>
              {candidateTrips.length === 0 && !loadingTrips ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                  Không có chuyến nào trong ngày {newDate}. Hãy thử chọn ngày khác.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {candidateTrips.map((trip) => {
                    const active = selectedTripId === trip.maChuyen;
                    return (
                      <button
                        key={trip.maChuyen}
                        type="button"
                        onClick={() => {
                          setSelectedTripId(trip.maChuyen);
                          setSelectedSeatId('');
                        }}
                        className={`p-3.5 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-sky-500 bg-sky-50/80 ring-2 ring-sky-500/20'
                            : 'border-slate-200 bg-white hover:border-sky-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            {formatVietnamDateTime(trip.gioKhoiHanh)}
                          </span>
                          <span className="text-xs font-bold text-orange-600">
                            {Number(trip.giaVeTu).toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          {trip.xe?.bienSo} · Còn {trip.availableSeats}/{trip.totalSeats} ghế
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedTripId && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  Chọn vị trí ghế mới {loadingSeats ? '(đang tải sơ đồ ghế...)' : ''}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
                  {seats.map((s) => {
                    const disabled = s.trangThai !== 'TRONG';
                    const chosen = selectedSeatId === s.maGhe;
                    return (
                      <button
                        key={s.maGhe}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedSeatId(s.maGhe)}
                        className={`py-2 px-1 rounded-lg border text-xs font-semibold transition-colors ${
                          disabled
                            ? 'bg-slate-200/70 border-slate-200 text-slate-400 cursor-not-allowed'
                            : chosen
                              ? 'bg-sky-600 border-sky-700 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-sky-400'
                        }`}
                      >
                        {s.soGhe}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Reason */}
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Lý do {mode === 'cancel' ? 'hủy vé' : 'đổi vé'} (không bắt buộc)
          </label>
          <input
            placeholder={mode === 'cancel' ? 'Ví dụ: Thay đổi kế hoạch di chuyển' : 'Ví dụ: Muốn đi khung giờ sớm hơn'}
            className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            value={lyDo}
            onChange={(e) => setLyDo(e.target.value)}
          />
        </div>

        {/* Submit */}
        {mode === 'cancel' ? (
          <Button
            variant="danger"
            className="w-full py-2.5"
            onClick={() => cancelMutation.mutate()}
            disabled={!maVe || cancelMutation.isPending}
          >
            {cancelMutation.isPending ? 'Đang xử lý hủy vé...' : 'Gửi yêu cầu hủy vé'}
          </Button>
        ) : (
          <Button
            variant="primary"
            className="w-full py-2.5"
            onClick={() => rescheduleMutation.mutate()}
            disabled={!maVe || !selectedTripId || !selectedSeatId || rescheduleMutation.isPending}
          >
            {rescheduleMutation.isPending ? 'Đang xử lý đổi vé...' : 'Xác nhận đổi chuyến / ghế'}
          </Button>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        {resultMsg && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 space-y-3">
            <div>{resultMsg}</div>
            <div className="flex flex-wrap gap-2">
              {topUpUrl && (
                <Button variant="primary" onClick={() => navigate(topUpUrl)}>
                  Thanh toán phần chênh lệch ngay
                </Button>
              )}
              <Link
                to="/my-tickets"
                className="inline-flex items-center px-4 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Xem lại Vé của tôi →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
