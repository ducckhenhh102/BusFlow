import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, useAuth, Button, DataTable, Modal, StatusBadge } from '@busflow/ui';

interface VehicleRow {
  maXe: string;
  bienSo: string;
  loaiXe: string;
  soTang: number;
  soCho: number;
  taiTrongKhoangHang: number;
  trangThai: string;
  trangThaiBaoTri: string;
}

interface SeatRow {
  maGhe: string;
  soGhe: string;
  loaiGhe: string;
  tang: number;
  hang: number;
  cot: number;
}

export default function FleetPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>('');
  const [openCreate, setOpenCreate] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    bienSo: '',
    loaiXe: 'GIUONG_NAM_36',
    hanDangKiem: '2028-12-31',
    taiTrongKhoangHang: 1200,
  });

  const { data: vehicles = [] } = useQuery<VehicleRow[]>({
    queryKey: ['vehicles'],
    queryFn: async () => (await apiClient.get('/api/v1/vehicles')).data,
  });

  useEffect(() => {
    if (!selectedId && vehicles.length > 0) {
      setSelectedId(vehicles[0].maXe);
    }
  }, [vehicles, selectedId]);

  const { data: seats = [] } = useQuery<SeatRow[]>({
    queryKey: ['vehicle-seats', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await apiClient.get(`/api/v1/vehicles/${selectedId}/seats`)).data,
  });

  const createMutation = useMutation({
    mutationFn: async () => apiClient.post('/api/v1/vehicles', form),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['vehicles'] });
      setOpenCreate(false);
    },
    onError: (err: any) => setErrorMsg(err?.response?.data?.message || 'Không thể thêm phương tiện'),
  });

  const { user } = useAuth();
  const maintenance = useMutation({
    mutationFn: (v: VehicleRow) =>
      apiClient.patch('/api/v1/vehicles/' + v.maXe, {
        trangThaiBaoTri: v.trangThaiBaoTri === 'DANG_BAO_TRI' ? 'BINH_THUONG' : 'DANG_BAO_TRI',
      }),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['vehicles'] });
    },
    onError: (e: any) => setErrorMsg(e.response?.data?.message || 'Không thể đổi trạng thái bảo trì'),
  });
  const selectedVehicle = vehicles.find((v) => v.maXe === selectedId);
  const floor1 = seats.filter((s) => s.tang === 1);
  const floor2 = seats.filter((s) => s.tang === 2);
  const isSleeper = selectedVehicle?.loaiXe === 'GIUONG_NAM_36' || selectedVehicle?.loaiXe === 'GIUONG_NAM_45';
  const gridColsClass = isSleeper ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">Đội xe & Sơ đồ ghế</h2>
        <Button onClick={() => setOpenCreate(true)}>Thêm phương tiện</Button>
      </div>
      {errorMsg && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div>
      )}
      {selectedVehicle && ['ADMIN', 'DOI_XE', 'DIEU_HANH'].includes(user?.chucVu ?? '') && (
        <Button
          variant="secondary"
          disabled={maintenance.isPending}
          onClick={() => maintenance.mutate(selectedVehicle)}
        >
          {selectedVehicle.trangThaiBaoTri === 'DANG_BAO_TRI' ? 'Hoàn tất bảo trì' : 'Bắt đầu bảo trì'} ·{' '}
          {selectedVehicle.bienSo}
        </Button>
      )}
      <DataTable
        rowKey={(v) => v.maXe}
        rows={vehicles}
        columns={[
          {
            header: 'Biển số',
            render: (v) => (
              <button className="text-blue-700 font-medium underline" onClick={() => setSelectedId(v.maXe)}>
                {v.bienSo}
              </button>
            ),
          },
          { header: 'Loại xe', render: (v) => v.loaiXe },
          { header: 'Số tầng / chỗ', render: (v) => `${v.soTang} tầng / ${v.soCho} chỗ` },
          {
            header: 'Trạng thái',
            render: (v) => (
              <StatusBadge label={v.trangThai} tone={v.trangThai === 'SAN_SANG' ? 'success' : 'warning'} />
            ),
          },
        ]}
      />

      {selectedVehicle && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h3 className="font-semibold text-slate-900">Sơ đồ ghế: {selectedVehicle.bienSo}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-700 mb-2">Tầng 1</h4>
              <div data-testid="seat-grid-floor-1" className={`grid ${gridColsClass} gap-2`}>
                {floor1.map((s) => (
                  <div key={s.maGhe} className="border rounded p-2 text-center text-xs bg-slate-50">
                    {s.soGhe}
                  </div>
                ))}
              </div>
            </div>
            {selectedVehicle.soTang === 2 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 mb-2">Tầng 2</h4>
                <div data-testid="seat-grid-floor-2" className={`grid ${gridColsClass} gap-2`}>
                  {floor2.map((s) => (
                    <div key={s.maGhe} className="border rounded p-2 text-center text-xs bg-blue-50">
                      {s.soGhe}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={openCreate} title="Thêm phương tiện mới" onClose={() => setOpenCreate(false)}>
        <div className="space-y-3">
          <input
            placeholder="Biển số (VD: 29B-500.05)"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.bienSo}
            onChange={(e) => setForm({ ...form, bienSo: e.target.value })}
          />
          <select
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.loaiXe}
            onChange={(e) => setForm({ ...form, loaiXe: e.target.value })}
          >
            <option value="GHE_NGOI_29">GHE_NGOI_29</option>
            <option value="LIMOUSINE_29">LIMOUSINE_29</option>
            <option value="GIUONG_NAM_36">GIUONG_NAM_36</option>
            <option value="GIUONG_NAM_45">GIUONG_NAM_45</option>
          </select>
          <input
            type="date"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.hanDangKiem}
            onChange={(e) => setForm({ ...form, hanDangKiem: e.target.value })}
          />
          <input
            type="number"
            placeholder="Tải trọng khoang hàng (kg)"
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={form.taiTrongKhoangHang}
            onChange={(e) => setForm({ ...form, taiTrongKhoangHang: Number(e.target.value) })}
          />
          <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
            Lưu phương tiện
          </Button>
        </div>
      </Modal>
    </div>
  );
}
