import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, Modal, StatusBadge, formatVietnamDateTime, useAuth } from '@busflow/ui';

type TicketFilterTab = 'HIEU_LUC' | 'DA_DOI' | 'DA_HUY' | 'DA_SU_DUNG' | 'ALL';

function getEffectiveStatus(t: any): 'HIEU_LUC' | 'DA_DOI' | 'DA_HUY' | 'DA_SU_DUNG' {
  if (t.trangThai === 'DA_HUY') return 'DA_HUY';
  if (t.trangThai === 'DA_DOI') return 'DA_DOI';
  const tripStatus = t.chiTiet?.datVe?.chuyen?.trangThai;
  if (t.trangThai === 'DA_LEN_XE' || t.trangThai === 'DA_SU_DUNG' || tripStatus === 'HOAN_THANH') {
    return 'DA_SU_DUNG';
  }
  return 'HIEU_LUC';
}

function getTicketStatusMeta(t: any): {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  stubClass: string;
  accentClass: string;
} {
  const effective = getEffectiveStatus(t);
  switch (effective) {
    case 'HIEU_LUC':
      return {
        label: 'Hiệu lực',
        tone: 'success',
        stubClass: 'bg-sky-50 text-sky-900 border-sky-100',
        accentClass: 'text-sky-700',
      };
    case 'DA_SU_DUNG': {
      const tripDone = t.chiTiet?.datVe?.chuyen?.trangThai === 'HOAN_THANH';
      return {
        label: tripDone ? 'Đã hoàn thành' : 'Đã lên xe',
        tone: 'neutral',
        stubClass: 'bg-slate-100 text-slate-700 border-slate-200',
        accentClass: 'text-slate-600',
      };
    }
    case 'DA_HUY':
      return {
        label: 'Đã hủy',
        tone: 'danger',
        stubClass: 'bg-rose-50/70 text-rose-800 border-rose-100',
        accentClass: 'text-rose-600',
      };
    case 'DA_DOI':
      return {
        label: 'Đã đổi vé',
        tone: 'warning',
        stubClass: 'bg-amber-50/80 text-amber-900 border-amber-100',
        accentClass: 'text-amber-700',
      };
  }
}

export function MyTicketsPage() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<TicketFilterTab>('ALL');
  const [passTicket, setPassTicket] = useState<any | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState(false);
  const [copiedQr, setCopiedQr] = useState<string>('');

  const copyQrCode = async (maQr: string) => {
    try {
      await navigator.clipboard.writeText(maQr);
      setCopiedQr(maQr);
      window.setTimeout(() => setCopiedQr((prev) => (prev === maQr ? '' : prev)), 2000);
    } catch {
      // Fallback for non-secure contexts
      window.prompt('Sao chép đầy đủ mã QR bên dưới:', maQr);
    }
  };

  const openBoardingPass = async (ticket: any) => {
    setPassTicket(ticket);
    setQrDataUrl('');
    setQrLoading(true);
    try {
      const res = await apiClient.get(`/api/v1/tickets/${ticket.maVe}/qr`);
      setQrDataUrl(res.data?.qrDataUrl || '');
    } catch {
      setQrDataUrl('');
    } finally {
      setQrLoading(false);
    }
  };

  const { data: tickets = [], isLoading } = useQuery<any[]>({
    queryKey: ['my-tickets', user?.maNguoiDung],
    enabled: Boolean(user),
    queryFn: async () => (await apiClient.get('/api/v1/tickets/my')).data,
  });

  const counts = useMemo(() => {
    const c = { ALL: tickets.length, HIEU_LUC: 0, DA_DOI: 0, DA_HUY: 0, DA_SU_DUNG: 0 };
    for (const t of tickets) {
      const eff = getEffectiveStatus(t);
      c[eff]++;
    }
    return c;
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    if (activeTab === 'ALL') return tickets;
    return tickets.filter((t) => getEffectiveStatus(t) === activeTab);
  }, [tickets, activeTab]);

  const downloadPdf = async (maVe: string) => {
    const res = await apiClient.get(`/api/v1/tickets/${maVe}/pdf/file`, { responseType: 'blob' });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `ve-busflow-${maVe.slice(0, 8)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  };

  const tabs: Array<{ id: TicketFilterTab; label: string; count: number; activeStyle: string }> = [
    { id: 'ALL', label: 'Tất cả', count: counts.ALL, activeStyle: 'bg-slate-900 text-white border-slate-900' },
    { id: 'HIEU_LUC', label: 'Hiệu lực', count: counts.HIEU_LUC, activeStyle: 'bg-sky-600 text-white border-sky-600' },
    { id: 'DA_DOI', label: 'Đã đổi vé', count: counts.DA_DOI, activeStyle: 'bg-amber-500 text-white border-amber-500' },
    { id: 'DA_HUY', label: 'Đã hủy', count: counts.DA_HUY, activeStyle: 'bg-rose-600 text-white border-rose-600' },
    { id: 'DA_SU_DUNG', label: 'Đã sử dụng', count: counts.DA_SU_DUNG, activeStyle: 'bg-slate-600 text-white border-slate-600' },
  ];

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
        <>
          {/* STATUS FILTER TABS */}
          <div className="flex flex-wrap items-center gap-2">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                    isSelected
                      ? `${tab.activeStyle} shadow-xs`
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredTickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
              Không có vé nào trong mục này.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTickets.map((t) => {
                const effectiveStatus = getEffectiveStatus(t);
                const statusMeta = getTicketStatusMeta(t);
                const isActive = effectiveStatus === 'HIEU_LUC';
                const isInactive = effectiveStatus === 'DA_HUY' || effectiveStatus === 'DA_DOI';
                const isUsed = effectiveStatus === 'DA_SU_DUNG';
                const chuyen = t.chiTiet?.datVe?.chuyen;
                const tuyen = chuyen?.tuyen;
                const canReview = chuyen?.trangThai === 'HOAN_THANH' && !isInactive;
                return (
                  <div
                    key={t.maVe}
                    className={`bg-white rounded-2xl border overflow-hidden flex flex-col sm:flex-row shadow-xs transition-opacity ${
                      isInactive ? 'border-slate-200/70 opacity-85' : 'border-slate-200/90'
                    }`}
                  >
                    <div
                      className={`p-5 sm:w-40 flex flex-col justify-between border-b sm:border-b-0 sm:border-r shrink-0 ${statusMeta.stubClass}`}
                    >
                      <div>
                        <div className={`text-xs font-medium ${statusMeta.accentClass}`}>Số ghế</div>
                        <div className={`text-3xl font-bold mt-0.5 ${isInactive ? 'line-through opacity-75' : ''}`}>
                          {t.chiTiet?.ghe?.soGhe}
                        </div>
                      </div>
                      <div className="space-y-0.5 mt-4">
                        <div className={`text-xs font-bold ${statusMeta.accentClass}`}>{tuyen?.maTuyenCode}</div>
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
                        {isInactive ? (
                          <div className="text-xs text-slate-400 italic">
                            {t.trangThai === 'DA_HUY'
                              ? 'Vé đã hủy — mã QR không còn giá trị lên xe'
                              : 'Vé đã được đổi sang chuyến/ghế mới — vui lòng dùng mã QR của vé mới'}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-mono text-xs bg-slate-50 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-lg inline-block break-all max-w-full">
                              {t.maQr}
                            </div>
                            <button
                              type="button"
                              onClick={() => copyQrCode(t.maQr)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors shrink-0"
                            >
                              {copiedQr === t.maQr ? 'Đã sao chép ✓' : 'Sao chép mã'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
                        {isActive && (
                          <>
                            <Button
                              variant="primary"
                              onClick={() => openBoardingPass(t)}
                              className="text-xs py-2 bg-[#0369A1] hover:bg-[#075985]"
                            >
                              Xuất trình vé QR
                            </Button>
                            <Button variant="secondary" onClick={() => downloadPdf(t.maVe)} className="text-xs py-2">
                              Tải vé PDF
                            </Button>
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
                        {isUsed && (
                          <>
                            <Button variant="secondary" onClick={() => downloadPdf(t.maVe)} className="text-xs py-2">
                              Tải vé PDF
                            </Button>
                            {canReview && !t.danhGia && (
                              <Link
                                to={`/reviews?maVe=${encodeURIComponent(t.maVe)}`}
                                className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition-colors"
                              >
                                Đánh giá chuyến đi
                              </Link>
                            )}
                            {t.danhGia && (
                              <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                                Đã đánh giá ★ {t.danhGia.soSao}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ONLINE BOARDING PASS MODAL */}
      <Modal
        open={Boolean(passTicket)}
        title="Thẻ lên xe điện tử (BusFlow E-Ticket)"
        onClose={() => setPassTicket(null)}
      >
        {passTicket && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#D4E3F1] overflow-hidden bg-white">
              <div className="bg-[#EDF4FB] px-4 py-3.5 border-b border-[#D4E3F1] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0369A1]">
                    {passTicket.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode || 'BUSFLOW'}
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {passTicket.chiTiet?.datVe?.chuyen?.tuyen
                      ? `${passTicket.chiTiet.datVe.chuyen.tuyen.benDi} → ${passTicket.chiTiet.datVe.chuyen.tuyen.benDen}`
                      : 'Chuyến xe BusFlow'}
                  </div>
                </div>
                <StatusBadge label="Hiệu lực" tone="success" />
              </div>

              <div className="p-4 grid grid-cols-2 gap-3 text-xs border-b border-dashed border-slate-200">
                <div>
                  <div className="text-slate-400">Số ghế</div>
                  <div className="text-xl font-extrabold text-[#0369A1] mt-0.5">
                    {passTicket.chiTiet?.ghe?.soGhe}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Biển số xe</div>
                  <div className="text-sm font-bold font-mono text-slate-900 mt-1">
                    {passTicket.chiTiet?.datVe?.chuyen?.xe?.bienSo || '—'}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">Giờ khởi hành</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">
                    {passTicket.chiTiet?.datVe?.chuyen?.gioKhoiHanh
                      ? formatVietnamDateTime(passTicket.chiTiet.datVe.chuyen.gioKhoiHanh)
                      : '—'}
                  </div>
                </div>
                {passTicket.chiTiet?.tramLen && passTicket.chiTiet?.tramXuong && (
                  <div className="col-span-2">
                    <div className="text-slate-400">Điểm đón → Điểm trả</div>
                    <div className="text-xs font-semibold text-slate-800 mt-0.5">
                      {passTicket.chiTiet.tramLen.tenTram} → {passTicket.chiTiet.tramXuong.tenTram}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-5 flex flex-col items-center justify-center gap-3 bg-slate-50/50">
                {qrLoading ? (
                  <div className="w-52 h-52 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                    Đang tạo mã QR...
                  </div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Mã QR lên xe"
                    className="w-52 h-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                  />
                ) : (
                  <div className="w-52 h-52 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-xs text-rose-700 text-center px-4">
                    Không tải được hình ảnh QR, vui lòng dùng mã bên dưới.
                  </div>
                )}
                <div className="text-[11px] font-mono text-slate-500 break-all text-center px-2">
                  {passTicket.maQr}
                </div>
                <button
                  type="button"
                  onClick={() => copyQrCode(passTicket.maQr)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                >
                  {copiedQr === passTicket.maQr ? 'Đã sao chép mã QR ✓' : 'Sao chép đầy đủ mã QR'}
                </button>
                <p className="text-xs text-slate-500 text-center">
                  Đưa mã QR này cho tài xế hoặc nhân viên soát vé khi lên xe.
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1 py-2 text-xs" onClick={() => downloadPdf(passTicket.maVe)}>
                Tải bản PDF lưu máy
              </Button>
              <Button variant="primary" className="flex-1 py-2 text-xs" onClick={() => setPassTicket(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
