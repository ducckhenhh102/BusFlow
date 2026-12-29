import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, Button, DataTable, Modal, StatusBadge } from '@busflow/ui';

interface RouteStop {
  maTram: string;
  thuTuDung: number;
  thoiGianDuKienPhut: number;
  giaTichLuyTuDau: string;
  kmTichLuy?: number | null;
  tram: { tenTram: string };
}

interface RouteRow {
  tuyenTrams?: RouteStop[];
  maTuyen: string;
  maTuyenCode: string;
  benDi: string;
  benDen: string;
  cuLy: number;
  giaToiThieu: string;
  giaToiDa: string;
  trangThai: string;
}

export default function RoutesPage() {
  const [selected, selectRoute] = useState<RouteRow | null>(null);
  const qc = useQueryClient();
  const [openRoute, setOpenRoute] = useState(false);
  const [openStop, setOpenStop] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    maTuyenCode: '',
    benDi: '',
    benDen: '',
    cuLy: 100,
    giaToiThieu: 100000,
    giaToiDa: 300000,
  });
  const [stopForm, setStopForm] = useState({ tenTram: '', diaChi: '', tinhThanh: '' });

  const { data: routes = [] } = useQuery<RouteRow[]>({
    queryKey: ['routes'],
    queryFn: async () => (await apiClient.get('/api/v1/routes')).data,
  });

  const distance = useMutation({
    mutationFn: async (route: RouteRow) =>
      apiClient.put('/api/v1/routes/' + route.maTuyen + '/stops', {
        stops: route.tuyenTrams?.map(
          ({ tram, maTram, thuTuDung, thoiGianDuKienPhut, giaTichLuyTuDau, kmTichLuy }) => ({
            maTram,
            thuTuDung,
            thoiGianDuKienPhut,
            giaTichLuyTuDau: Number(giaTichLuyTuDau),
            kmTichLuy,
          }),
        ),
      }),
    onSuccess: () => {
      selectRoute(null);
      qc.invalidateQueries({ queryKey: ['routes'] });
    },
  });
  const { data: stations = [] } = useQuery<{ maTram: string; tenTram: string }[]>({
    queryKey: ['stops'],
    enabled: Boolean(selected),
    queryFn: async () => (await apiClient.get('/api/v1/stops')).data,
  });
  const createRouteMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/routes', form),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['routes'] });
      setOpenRoute(false);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể tạo tuyến đường'),
  });

  const deactivateMutation = useMutation({
    mutationFn: async (maTuyen: string) =>
      apiClient.patch(`/api/v1/routes/${maTuyen}`, { trangThai: 'NGUNG_KHAI_THAC' }),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['routes'] });
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể ngừng khai thác tuyến'),
  });

  const createStopMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/stops', stopForm),
    onSuccess: () => {
      setErrorMsg('');
      setOpenStop(false);
      qc.invalidateQueries({ queryKey: ['stops'] });
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể tạo trạm dừng'),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Tuyến đường & Trạm dừng</h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setOpenStop(true)}>
            Thêm trạm
          </Button>
          <Button onClick={() => setOpenRoute(true)}>Thêm tuyến</Button>
        </div>
      </div>
      {errorMsg && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div>
      )}
      {selected && (
        <Modal open title={'Km tích lũy · ' + selected.maTuyenCode} onClose={() => selectRoute(null)}>
          <form
            className="space-y-3 max-h-[65vh] overflow-auto"
            onSubmit={(e) => {
              e.preventDefault();
              distance.mutate(selected);
            }}
          >
            <p className="text-sm">
              Nhập theo thứ tự từ đầu tuyến đến {selected.cuLy} km. Mốc đầu là 0 km và 0 phút.
            </p>
            <button
              type="button"
              className="text-blue-700"
              onClick={() =>
                selectRoute({
                  ...selected,
                  tuyenTrams: [
                    ...(selected.tuyenTrams ?? []),
                    {
                      maTram: '',
                      thuTuDung: (selected.tuyenTrams?.length ?? 0) + 1,
                      thoiGianDuKienPhut: 0,
                      giaTichLuyTuDau: '0',
                      kmTichLuy: selected.tuyenTrams?.length ? null : 0,
                      tram: { tenTram: '' },
                    },
                  ],
                })
              }
            >
              + Thêm điểm dừng
            </button>
            {selected.tuyenTrams?.map((stop, i, all) => (
              <label className="grid grid-cols-2 gap-2 border-t pt-2" key={i}>
                <select
                  required
                  className="border rounded"
                  aria-label={'Trạm ' + (i + 1)}
                  value={stop.maTram}
                  onChange={(e) =>
                    selectRoute({
                      ...selected,
                      tuyenTrams: all.map((s) => (s === stop ? { ...s, maTram: e.target.value } : s)),
                    })
                  }
                >
                  <option value="">Chọn trạm {i + 1}</option>
                  {stations.map((t) => (
                    <option key={t.maTram} value={t.maTram}>
                      {t.tenTram}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    selectRoute({
                      ...selected,
                      tuyenTrams: all.filter((s) => s !== stop).map((s, j) => ({ ...s, thuTuDung: j + 1 })),
                    })
                  }
                >
                  Bỏ điểm {i + 1}
                </button>
                <span>Phút tích lũy</span>
                <input
                  className="border"
                  type="number"
                  min="0"
                  required
                  value={stop.thoiGianDuKienPhut}
                  onChange={(e) =>
                    selectRoute({
                      ...selected,
                      tuyenTrams: all.map((s) =>
                        s === stop ? { ...s, thoiGianDuKienPhut: Number(e.target.value) } : s,
                      ),
                    })
                  }
                />
                <span>Giá tích lũy (đ)</span>
                <input
                  className="border"
                  type="number"
                  min="0"
                  required
                  value={stop.giaTichLuyTuDau}
                  onChange={(e) =>
                    selectRoute({
                      ...selected,
                      tuyenTrams: all.map((s) => (s === stop ? { ...s, giaTichLuyTuDau: e.target.value } : s)),
                    })
                  }
                />
                <span>Km tích lũy</span>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  max={selected.cuLy}
                  className="border p-2 w-28 rounded"
                  value={stop.kmTichLuy ?? ''}
                  onChange={(e) =>
                    selectRoute({
                      ...selected,
                      tuyenTrams: all.map((s) =>
                        s === stop
                          ? { ...s, kmTichLuy: e.target.value === '' ? null : Number(e.target.value) }
                          : s,
                      ),
                    })
                  }
                />
              </label>
            ))}
            {distance.isError && (
              <p role="alert">Kiểm tra thứ tự km. Không thể sửa mốc đã chốt khi tuyến đang hoạt động.</p>
            )}
            {!!selected.tuyenTrams?.length && (
              <button className="bg-blue-700 text-white p-2 rounded" disabled={distance.isPending}>
                Lưu cự ly
              </button>
            )}
          </form>
        </Modal>
      )}
      <DataTable
        rowKey={(r) => r.maTuyen}
        rows={routes}
        columns={[
          { header: 'Mã tuyến', render: (r) => r.maTuyenCode },
          { header: 'Hành trình', render: (r) => `${r.benDi} → ${r.benDen}` },
          {
            header: 'Cự ly',
            render: (r) => (
              <button
                className="text-blue-700 underline"
                onClick={() => {
                  distance.reset();
                  selectRoute({
                    ...r,
                    tuyenTrams: r.tuyenTrams?.map((s, i, a) => ({
                      ...s,
                      kmTichLuy: s.kmTichLuy ?? (i === 0 ? 0 : i === a.length - 1 ? r.cuLy : null),
                    })),
                  });
                }}
              >
                {r.cuLy} km · Chi tiết
              </button>
            ),
          },
          {
            header: 'Khung giá',
            render: (r) => `${Number(r.giaToiThieu).toLocaleString()} - ${Number(r.giaToiDa).toLocaleString()} đ`,
          },
          {
            header: 'Trạng thái',
            render: (r) => (
              <StatusBadge label={r.trangThai} tone={r.trangThai === 'HOAT_DONG' ? 'success' : 'neutral'} />
            ),
          },
          {
            header: 'Thao tác',
            render: (r) => (
              <Button variant="danger" onClick={() => deactivateMutation.mutate(r.maTuyen)}>
                Ngừng khai thác
              </Button>
            ),
          },
        ]}
      />
      <Modal open={openRoute} title="Tạo tuyến mới" onClose={() => setOpenRoute(false)}>
        <div className="space-y-3">
          <input
            placeholder="Mã tuyến (VD: HN-QN)"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.maTuyenCode}
            onChange={(e) => setForm({ ...form, maTuyenCode: e.target.value })}
          />
          <input
            placeholder="Bến đi"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.benDi}
            onChange={(e) => setForm({ ...form, benDi: e.target.value })}
          />
          <input
            placeholder="Bến đến"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.benDen}
            onChange={(e) => setForm({ ...form, benDen: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              placeholder="Cự ly (km)"
              className="border rounded px-2 py-1.5 text-sm"
              value={form.cuLy}
              onChange={(e) => setForm({ ...form, cuLy: Number(e.target.value) })}
            />
            <input
              type="number"
              placeholder="Giá tối thiểu"
              className="border rounded px-2 py-1.5 text-sm"
              value={form.giaToiThieu}
              onChange={(e) => setForm({ ...form, giaToiThieu: Number(e.target.value) })}
            />
            <input
              type="number"
              placeholder="Giá tối đa"
              className="border rounded px-2 py-1.5 text-sm"
              value={form.giaToiDa}
              onChange={(e) => setForm({ ...form, giaToiDa: Number(e.target.value) })}
            />
          </div>
          <Button onClick={() => createRouteMutation.mutate()} disabled={createRouteMutation.isPending}>
            Lưu tuyến
          </Button>
        </div>
      </Modal>
      <Modal open={openStop} title="Thêm trạm dừng" onClose={() => setOpenStop(false)}>
        <div className="space-y-3">
          <input
            placeholder="Tên trạm"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={stopForm.tenTram}
            onChange={(e) => setStopForm({ ...stopForm, tenTram: e.target.value })}
          />
          <input
            placeholder="Địa chỉ"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={stopForm.diaChi}
            onChange={(e) => setStopForm({ ...stopForm, diaChi: e.target.value })}
          />
          <input
            placeholder="Tỉnh / Thành"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={stopForm.tinhThanh}
            onChange={(e) => setStopForm({ ...stopForm, tinhThanh: e.target.value })}
          />
          <Button onClick={() => createStopMutation.mutate()} disabled={createStopMutation.isPending}>
            Lưu trạm
          </Button>
        </div>
      </Modal>
    </div>
  );
}
