import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient, Button } from '@busflow/ui';

export function CounterBookingPage() {
  const [form, setForm] = useState({
    maChuyen: '',
    maTramLen: '',
    maTramXuong: '',
    maGhe: '',
    kenhBan: 'TAI_QUAY' as 'TAI_QUAY' | 'DAI_LY',
    phuongThuc: 'TIEN_MAT' as 'TIEN_MAT' | 'CHUYEN_KHOAN',
    hoTen: '',
    soDienThoai: '',
  });
  const [result, setResult] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/api/v1/bookings/counter', {
        maChuyen: form.maChuyen,
        maTramLen: form.maTramLen,
        maTramXuong: form.maTramXuong,
        maGheList: [form.maGhe],
        kenhBan: form.kenhBan,
        phuongThuc: form.phuongThuc,
        khachHang: { hoTen: form.hoTen, soDienThoai: form.soDienThoai },
      });
      return res.data;
    },
    onSuccess: (data) => {
      setErrorMsg('');
      setResult(data);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể xuất vé tại quầy'),
  });

  return (
    <div className="max-w-xl bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Bán vé tại quầy / Đại lý</h2>
        <p className="text-xs text-slate-500 mt-0.5">Xuất vé trực tiếp cho hành khách mua tại phòng vé hoặc đại lý ủy quyền</p>
      </div>
      {errorMsg && <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{errorMsg}</div>}
      <div className="grid grid-cols-1 gap-3">
        <input placeholder="Mã chuyến (UUID)" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.maChuyen} onChange={(e) => setForm({ ...form, maChuyen: e.target.value })} />
        <input placeholder="Mã trạm lên (UUID)" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.maTramLen} onChange={(e) => setForm({ ...form, maTramLen: e.target.value })} />
        <input placeholder="Mã trạm xuống (UUID)" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.maTramXuong} onChange={(e) => setForm({ ...form, maTramXuong: e.target.value })} />
        <input placeholder="Mã ghế (UUID)" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.maGhe} onChange={(e) => setForm({ ...form, maGhe: e.target.value })} />
        <input placeholder="Họ tên khách" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.hoTen} onChange={(e) => setForm({ ...form, hoTen: e.target.value })} />
        <input placeholder="Số điện thoại" className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500" value={form.soDienThoai} onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })} />
        <div className="flex flex-col sm:flex-row gap-2.5">
          <select className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 flex-1" value={form.kenhBan} onChange={(e) => setForm({ ...form, kenhBan: e.target.value as 'TAI_QUAY' | 'DAI_LY' })}>
            <option value="TAI_QUAY">Tại quầy</option>
            <option value="DAI_LY">Đại lý</option>
          </select>
          <select className="border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 flex-1" value={form.phuongThuc} onChange={(e) => setForm({ ...form, phuongThuc: e.target.value as 'TIEN_MAT' | 'CHUYEN_KHOAN' })}>
            <option value="TIEN_MAT">Tiền mặt</option>
            <option value="CHUYEN_KHOAN">Chuyển khoản</option>
          </select>
        </div>
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>Xuất vé ngay</Button>
      </div>
      {result && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 break-all">
          Xuất vé thành công! Mã đơn: <strong className="font-mono">{result.maDatVe}</strong> · Tổng tiền: <strong>{Number(result.tongTien).toLocaleString('vi-VN')} đ</strong>
        </div>
      )}
    </div>
  );
}
