import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient, Button, formatVietnamDateTime, useAuth } from '@busflow/ui';

export function ReviewTripPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const [maVe, setMaVe] = useState(searchParams.get('maVe') || '');
  const [soSao, setSoSao] = useState(5);
  const [noiDung, setNoiDung] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data: myTickets = [], isLoading } = useQuery<any[]>({
    queryKey: ['my-tickets', user?.maNguoiDung],
    enabled: Boolean(user),
    queryFn: async () => (await apiClient.get('/api/v1/tickets/my')).data,
  });

  const pendingReviewTickets = useMemo(
    () =>
      myTickets.filter(
        (t) =>
          !t.danhGia &&
          t.trangThai !== 'DA_HUY' &&
          t.trangThai !== 'DA_DOI' &&
          t.chiTiet?.datVe?.chuyen?.trangThai === 'HOAN_THANH',
      ),
    [myTickets],
  );

  useEffect(() => {
    if (!user) return;
    const stillValid = pendingReviewTickets.some((t) => t.maVe === maVe);
    if (!stillValid) {
      setMaVe(pendingReviewTickets[0]?.maVe || '');
    }
  }, [user, pendingReviewTickets, maVe]);

  const reviewMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/api/v1/reviews', { maVe, soSao, noiDung })).data,
    onSuccess: () => {
      setErrMsg('');
      setNoiDung('');
      setMaVe('');
      setMsg('Cảm ơn bạn đã đánh giá chuyến đi!');
      qc.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err: any) => {
      setMsg('');
      setErrMsg(err?.response?.data?.message || 'Không thể gửi đánh giá');
    },
  });

  return (
    <div className="max-w-xl mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Đánh giá chuyến đi</h1>
          <p className="text-sm text-slate-500 mt-1">
            Chia sẻ trải nghiệm thực tế cho các chuyến xe đã hoàn thành để BusFlow phục vụ tốt hơn.
          </p>
        </div>

        {!user ? (
          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-xs sm:text-sm text-sky-900 flex items-center justify-between gap-3">
            <span>Vui lòng đăng nhập tài khoản hành khách để đánh giá chuyến đi của bạn.</span>
            <Link to="/login" className="font-bold text-sky-700 hover:underline shrink-0">
              Đăng nhập →
            </Link>
          </div>
        ) : isLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Đang tải danh sách chuyến đi...</div>
        ) : pendingReviewTickets.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-3">
            {msg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-medium text-emerald-800">
                {msg}
              </div>
            )}
            <div className="text-sm font-semibold text-slate-800">
              Hiện không còn chuyến đi nào chờ đánh giá
            </div>
            <p className="text-xs text-slate-500">
              Tất cả các vé đã hoàn thành của bạn đều đã được đánh giá, hoặc chuyến xe sắp tới chưa hoàn thành.
            </p>
            <div className="pt-1">
              <Link
                to="/my-tickets"
                className="inline-flex items-center px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-sky-50 hover:border-sky-200 text-xs font-semibold text-slate-700 hover:text-sky-700 transition-colors"
              >
                Xem Vé của tôi →
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Chọn vé chờ đánh giá ({pendingReviewTickets.length})
                </label>
                <select
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  value={maVe}
                  onChange={(e) => setMaVe(e.target.value)}
                >
                  {pendingReviewTickets.map((t) => {
                    const c = t.chiTiet?.datVe?.chuyen;
                    return (
                      <option key={t.maVe} value={t.maVe}>
                        Ghế {t.chiTiet?.ghe?.soGhe} · {c?.tuyen?.maTuyenCode} ({c?.tuyen?.benDi} → {c?.tuyen?.benDen}) ·{' '}
                        {c?.gioKhoiHanh ? formatVietnamDateTime(c.gioKhoiHanh) : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mức độ hài lòng</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSoSao(s)}
                      className={`px-3.5 py-2 rounded-xl border text-sm font-semibold transition-all ${
                        s <= soSao
                          ? 'bg-amber-50 border-amber-300 text-amber-600'
                          : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      ★ {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nhận xét chi tiết</label>
                <textarea
                  placeholder="Nhận xét về chuyến xe, tài xế, giờ khởi hành..."
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  rows={4}
                  value={noiDung}
                  onChange={(e) => setNoiDung(e.target.value)}
                />
              </div>
            </div>

            <Button
              variant="primary"
              className="w-full py-2.5"
              onClick={() => reviewMutation.mutate()}
              disabled={!maVe || reviewMutation.isPending}
            >
              {reviewMutation.isPending ? 'Đang gửi đánh giá...' : 'Gửi đánh giá'}
            </Button>
            {errMsg && <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{errMsg}</div>}
            {msg && <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}
          </>
        )}
      </div>
    </div>
  );
}
