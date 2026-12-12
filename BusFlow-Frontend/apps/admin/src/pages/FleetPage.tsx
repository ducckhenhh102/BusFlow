import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, DataTable, StatusBadge } from '@busflow/ui';

interface VehicleRow {
  maXe: string;
  bienSo: string;
  loaiXe: string;
  soTang: number;
  soCho: number;
  taiTrongKhoangHang: number;
  trangThai: string;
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
  const [selectedId, setSelectedId] = useState<string>('');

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

  const selectedVehicle = vehicles.find((v) => v.maXe === selectedId);
  const floor1 = seats.filter((s) => s.tang === 1);
  const floor2 = seats.filter((s) => s.tang === 2);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Đội xe & Sơ đồ ghế</h2>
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
          { header: 'Trạng thái', render: (v) => <StatusBadge label={v.trangThai} tone={v.trangThai === 'SAN_SANG' ? 'success' : 'warning'} /> },
        ]}
      />

      {selectedVehicle && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h3 className="font-semibold text-slate-900">Sơ đồ ghế: {selectedVehicle.bienSo}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-700 mb-2">Tầng 1</h4>
              <div className="grid grid-cols-4 gap-2">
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
                <div className="grid grid-cols-4 gap-2">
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
    </div>
  );
}
