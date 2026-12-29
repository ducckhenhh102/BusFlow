import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './auth';
import { apiClient } from './api';

const forms = [
  ['complaints', 'Khiếu nại', 'CSKH', 'HANH_KHACH'],
  ['incidents', 'Sự cố chuyến', 'DIEU_HANH'],
  ['plans', 'Kế hoạch vận tải', 'DIEU_HANH', 'LANH_DAO'],
  ['checks', 'Đối chiếu sao kê', 'KE_TOAN'],
  ['expenses', 'Chi phí chuyến', 'KE_TOAN'],
  ['maintenance', 'Lịch sử bảo trì', 'DOI_XE'],
];
export function Operations() {
  const { user } = useAuth();
  const choices = forms.filter(
    (f) => user?.chucVu === 'ADMIN' || f.slice(2).includes(user?.chucVu || user?.vaiTro || ''),
  );
  const [tab, select] = useState('');
  const kind = choices.find((f) => f[0] === tab)?.[0] || choices[0]?.[0];
  return (
    <section className="mx-auto p-4 max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">{user?.maKhachHang ? 'Hỗ trợ vé của tôi' : 'Hồ sơ vận hành'}</h1>
      <nav className="flex gap-2 flex-wrap">
        {choices.map(([key, label]) => (
          <button
            key={key}
            onClick={() => select(key)}
            className={'rounded-lg px-4 py-2 ' + (kind === key ? 'bg-blue-700 text-white' : 'bg-white border')}
          >
            {label}
          </button>
        ))}
      </nav>
      {kind && <Records key={kind} kind={kind} />}
    </section>
  );
}

type Row = {
  maThanhToan?: string;
  maHoanTien?: string;
  soTienDoiTac?: string;
  soTienHeThong?: string;
  id: string;
  noiDung: string;
  taoLuc: string;
  ketQua?: string;
  soTien?: string;
  maChungTu?: string;
  maVe?: string;
  maChuyen?: string;
  maTuyen?: string;
  maXe?: string;
  soChuyen?: number;
  tuNgay?: string;
  denNgay?: string;
  daDuyet?: boolean;
};
function Records({ kind }: { kind: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const passenger = user?.vaiTro === 'HANH_KHACH';
  const check = kind === 'checks';
  const plan = kind === 'plans',
    expense = kind === 'expenses',
    complaint = kind === 'complaints';
  const url = '/api/v1/operations/' + kind;
  const queryKey = [url, user?.maNguoiDung];
  const records = useQuery<Row[]>({ queryKey, queryFn: async () => (await apiClient.get(url)).data });
  const tickets = useQuery({
    queryKey: ['my-tickets'],
    enabled: passenger,
    queryFn: async () => (await apiClient.get('/api/v1/tickets/my')).data,
  });
  const references = useQuery({
    queryKey: ['references', kind, user?.maNguoiDung],
    enabled: plan || kind === 'incidents' || expense,
    queryFn: async () =>
      (await apiClient.get('/api/v1/' + (plan ? 'routes' : expense ? 'analytics/operations' : 'schedules'))).data,
  });
  const options = expense ? references.data?.trips : references.data;
  const save = useMutation({
    mutationFn: async ({ form, id }: { form: HTMLFormElement; id?: string }) => {
      const values: Record<string, unknown> = Object.fromEntries(new FormData(form).entries());
      if (plan && !id) {
        values.soChuyen = Number(values.soChuyen);
        for (const k of ['tuNgay', 'denNgay']) values[k] = new Date(String(values[k])).toISOString();
      }
      if (check) {
        values.refund = values.refund === 'yes';
        values.soTienDoiTac = Number(values.soTienDoiTac);
      }
      if (expense) values.soTien = Number(values.soTien);
      if (plan && id) values.daDuyet = values.daDuyet === 'yes';
      await apiClient.post(id ? url + '/' + id + '/close' : url, values);
      form.reset();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });
  const field = 'border bg-white p-2 rounded min-w-0';
  const btn = 'rounded bg-blue-700 text-white px-4 py-2 disabled:opacity-50';
  const create = kind !== 'maintenance' && (!complaint || passenger) && !(plan && user?.chucVu === 'LANH_DAO');
  const close = !passenger && (complaint || kind === 'incidents' || (plan && user?.chucVu === 'LANH_DAO'));
  return (
    <>
      {create && (
        <form
          className="grid gap-3 p-4 border bg-white rounded-xl"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ form: e.currentTarget });
          }}
        >
          {passenger ? (
            <select required className={field} name="reference" aria-label="Vé cần hỗ trợ">
              <option value="">Chọn vé cần hỗ trợ</option>
              {tickets.data?.map((t: any) => (
                <option key={t.maVe} value={t.maVe}>
                  {t.chiTiet?.datVe?.chuyen?.tuyen?.maTuyenCode} · Ghế {t.chiTiet?.ghe?.soGhe} · {t.maVe}
                </option>
              ))}
            </select>
          ) : Array.isArray(options) ? (
            <select required name="reference" className={field} aria-label="Chọn hành trình">
              <option value="">{plan ? 'Chọn tuyến' : 'Chọn chuyến'}</option>
              {options.map((o: any) => (
                <option key={plan ? o.maTuyen : o.maChuyen} value={plan ? o.maTuyen : o.maChuyen}>
                  {o.maTuyenCode || o.tuyen?.maTuyenCode} ·{' '}
                  {plan
                    ? o.benDi + ' → ' + o.benDen
                    : new Date(o.gioKhoiHanh).toLocaleString('vi-VN') + ' · ' + (o.bienSo || o.xe?.bienSo || '')}
                </option>
              ))}
            </select>
          ) : (
            <input
              required
              className={field}
              name="reference"
              placeholder={
                check ? 'Mã thanh toán hoặc hoàn tiền (UUID)' : plan ? 'Mã tuyến (UUID)' : 'Mã chuyến (UUID)'
              }
            />
          )}
          {plan && (
            <>
              <label>
                Từ ngày <input className={field} type="date" name="tuNgay" required />
              </label>
              <label>
                Đến ngày <input className={field} type="date" name="denNgay" required />
              </label>
              <input
                className={field}
                type="number"
                min={1}
                name="soChuyen"
                placeholder="Số chuyến dự kiến"
                required
              />
            </>
          )}
          {check && (
            <>
              <select name="refund" className={field}>
                <option value="no">Khoản thu</option>
                <option value="yes">Khoản hoàn</option>
              </select>
              <input
                name="soTienDoiTac"
                type="number"
                className={field}
                placeholder="Số tiền trên sao kê"
                min={0}
                step="0.01"
                required
              />
            </>
          )}
          {expense && (
            <>
              <input required className={field} name="maChungTu" minLength={3} placeholder="Mã chứng từ" />
              <input required className={field} name="soTien" type="number" min={1} placeholder="Số tiền (đồng)" />
            </>
          )}
          <textarea
            className={field}
            name="noiDung"
            required
            minLength={3}
            maxLength={1000}
            placeholder="Nội dung hồ sơ"
          />
          <button className={btn} disabled={save.isPending}>
            Gửi hồ sơ
          </button>
        </form>
      )}
      {save.isError && (
        <p role="alert" className="text-red-700">
          Không lưu được. Kiểm tra mã, dữ liệu và quyền thao tác.
        </p>
      )}
      {records.isError ? (
        <p>Không tải được hồ sơ.</p>
      ) : records.isLoading ? (
        <p>Đang tải…</p>
      ) : !records.data?.length ? (
        <p>Chưa có hồ sơ.</p>
      ) : null}
      {records.data?.map((r) => (
        <article key={r.id} className="rounded-xl bg-white border p-4 space-y-2">
          <div className="text-sm text-slate-500 break-all">
            {new Date(r.taoLuc).toLocaleString('vi-VN')} ·{' '}
            {r.maThanhToan || r.maHoanTien || r.maVe || r.maChuyen || r.maTuyen || r.maXe}
          </div>
          <p className="font-medium break-words">{r.noiDung}</p>
          {check && (
            <p>
              Hệ thống {r.soTienHeThong} · Đối tác {r.soTienDoiTac} · Lệch{' '}
              {(Number(r.soTienHeThong) - Number(r.soTienDoiTac)).toFixed(2)} đ
            </p>
          )}
          {r.soTien && (
            <p>
              {r.maChungTu} · {Number(r.soTien).toLocaleString('vi-VN')} đ
            </p>
          )}
          {plan && (
            <p>
              {r.soChuyen} chuyến · {r.tuNgay?.slice(0, 10)} → {r.denNgay?.slice(0, 10)}
            </p>
          )}
          {r.ketQua ? (
            <p>
              {plan ? (r.daDuyet ? 'Đã duyệt' : 'Từ chối') : 'Đã xử lý'} · {r.ketQua}
            </p>
          ) : (
            !expense && !check && <p>Đang mở</p>
          )}
          {close && !r.ketQua && (
            <form
              className="flex gap-2 flex-wrap"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({ form: e.currentTarget, id: r.id });
              }}
            >
              {plan && (
                <select name="daDuyet" className={field}>
                  <option value="yes">Phê duyệt</option>
                  <option value="no">Từ chối</option>
                </select>
              )}
              <input
                className={field + ' flex-1'}
                name="ketQua"
                required
                minLength={3}
                placeholder="Kết quả và lý do"
              />
              <button className={btn} disabled={save.isPending}>
                Xác nhận
              </button>
            </form>
          )}
        </article>
      ))}
    </>
  );
}
