import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, Button, useAuth } from '@busflow/ui';

export function CancelReschedulePage() {
  const { user } = useAuth();
  const [maVe, setMaVe] = useState('');
  const [lyDo, setLyDo] = useState('');
  const [msg, setMsg] = useState('');

  const cancelMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/api/v1/after-sales/cancel', { maVe, lyDo })).data,
    onSuccess: (res) => {
      setMsg(`Kết quả hủy vé: ${res.yeuCau?.trangThai}${res.hoanTien ? ` | Hoàn tiền: ${res.hoanTien.trangThai}` : ''}`);
    },
    onError: (err: any) => setMsg(err?.response?.data?.message || 'Không thể hủy vé'),
  });

  return (
    <div className="max-w-xl mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Hủy / Đổi vé trực tuyến</h1>
          <p className="text-sm text-slate-500 mt-1">
            Phí hủy vé và hoàn tiền được tính tự động theo chính sách thời điểm trước giờ khởi hành.
          </p>
        </div>
        {!user && (
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center justify-between gap-3">
            <span>Vui lòng đăng nhập tài khoản đã đặt vé để gửi yêu cầu hủy/đổi.</span>
            <Link to="/login" className="font-bold text-sky-700 hover:underline shrink-0">
              Đăng nhập →
            </Link>
          </div>
        )}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mã vé (UUID)</label>
            <input
              placeholder="Mã vé (UUID)"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={maVe}
              onChange={(e) => setMaVe(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Lý do hủy/đổi</label>
            <input
              placeholder="Lý do hủy/đổi"
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              value={lyDo}
              onChange={(e) => setLyDo(e.target.value)}
            />
          </div>
        </div>
        <Button variant="danger" className="w-full py-2.5" onClick={() => cancelMutation.mutate()} disabled={!maVe || cancelMutation.isPending}>
          Gửi yêu cầu hủy vé
        </Button>
        {msg && <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800">{msg}</div>}
      </div>
    </div>
  );
}
