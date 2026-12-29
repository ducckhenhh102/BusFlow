import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, useAuth } from '@busflow/ui';

export function ReviewTripPage() {
  const { user } = useAuth();
  const [maVe, setMaVe] = useState('');
  const [soSao, setSoSao] = useState(5);
  const [noiDung, setNoiDung] = useState('');
  const [msg, setMsg] = useState('');

  const reviewMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/api/v1/reviews', { maVe, soSao, noiDung })).data,
    onSuccess: () => setMsg('Cảm ơn bạn đã đánh giá chuyến đi!'),
    onError: (err: any) => setMsg(err?.response?.data?.message || 'Không thể gửi đánh giá'),
  });

  return (
    <div className="max-w-xl mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Đánh giá chuyến đi</h1>
          <p className="text-sm text-slate-500 mt-1">Chia sẻ trải nghiệm thực tế để giúp BusFlow nâng cao chất lượng dịch vụ.</p>
        </div>
        {!user && (
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center justify-between gap-3">
            <span>Vui lòng đăng nhập tài khoản hành khách để gửi đánh giá chuyến đi.</span>
            <Link to="/login" className="font-bold text-sky-700 hover:underline shrink-0">
              Đăng nhập →
            </Link>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mã vé đã hoàn thành</label>
            <input
              placeholder="Mã vé (UUID)"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={maVe}
              onChange={(e) => setMaVe(e.target.value)}
            />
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

        <Button variant="primary" className="w-full py-2.5" onClick={() => reviewMutation.mutate()} disabled={!maVe || reviewMutation.isPending}>
          Gửi đánh giá
        </Button>
        {msg && <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}
      </div>
    </div>
  );
}
