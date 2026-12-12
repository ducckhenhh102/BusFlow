import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function ReviewTripPage() {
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
    <div className="max-w-lg mx-auto p-5 bg-white rounded-xl border mt-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Đánh giá chuyến đi</h1>
      <input placeholder="Mã vé (UUID)" className="w-full border rounded px-3 py-2 text-sm" value={maVe} onChange={(e) => setMaVe(e.target.value)} />
      <select className="w-full border rounded px-3 py-2 text-sm" value={soSao} onChange={(e) => setSoSao(Number(e.target.value))}>
        {[5, 4, 3, 2, 1].map((s) => (
          <option key={s} value={s}>{s} sao</option>
        ))}
      </select>
      <textarea placeholder="Nhận xét về chuyến xe..." className="w-full border rounded px-3 py-2 text-sm" rows={3} value={noiDung} onChange={(e) => setNoiDung(e.target.value)} />
      <Button onClick={() => reviewMutation.mutate()} disabled={!maVe || reviewMutation.isPending}>Gửi đánh giá</Button>
      {msg && <div className="p-3 rounded bg-slate-50 border text-sm text-slate-800">{msg}</div>}
    </div>
  );
}
