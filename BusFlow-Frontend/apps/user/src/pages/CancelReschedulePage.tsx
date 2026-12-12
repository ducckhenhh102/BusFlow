import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function CancelReschedulePage() {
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
    <div className="max-w-lg mx-auto p-5 bg-white rounded-xl border mt-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Hủy / Đổi vé trực tuyến</h1>
      <input placeholder="Mã vé (UUID)" className="w-full border rounded px-3 py-2 text-sm" value={maVe} onChange={(e) => setMaVe(e.target.value)} />
      <input placeholder="Lý do hủy/đổi" className="w-full border rounded px-3 py-2 text-sm" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
      <Button onClick={() => cancelMutation.mutate()} disabled={!maVe || cancelMutation.isPending}>Gửi yêu cầu hủy vé</Button>
      {msg && <div className="p-3 rounded bg-slate-50 border text-sm text-slate-800">{msg}</div>}
    </div>
  );
}
