import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, DataTable, StatusBadge } from '@busflow/ui';

interface ScheduleRow {
  maChuyen: string;
  gioKhoiHanh: string;
  giaVeCoBan: string;
  trangThai: string;
  tuyen?: { maTuyenCode: string; benDi: string; benDen: string };
  xe?: { bienSo: string };
  phanCongs?: { nhanVien: { hoTen: string }; nhiemVu: string }[];
}

export default function SchedulesPage() {
  const { data: schedules = [] } = useQuery<ScheduleRow[]>({
    queryKey: ['schedules'],
    queryFn: async () => (await apiClient.get('/api/v1/schedules')).data,
  });

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-slate-900">Lịch chạy & Phân công kíp lái</h2>
      <DataTable
        rowKey={(s) => s.maChuyen}
        rows={schedules}
        columns={[
          { header: 'Tuyến', render: (s) => s.tuyen?.maTuyenCode ?? '-' },
          { header: 'Xe', render: (s) => s.xe?.bienSo ?? '-' },
          { header: 'Khởi hành', render: (s) => new Date(s.gioKhoiHanh).toLocaleString('vi-VN') },
          { header: 'Giá cơ bản', render: (s) => `${Number(s.giaVeCoBan).toLocaleString()} đ` },
          {
            header: 'Kíp lái',
            render: (s) => s.phanCongs?.map((p) => `${p.nhanVien.hoTen} (${p.nhiemVu})`).join(', ') || 'Chưa phân công',
          },
          { header: 'Trạng thái', render: (s) => <StatusBadge label={s.trangThai} tone="success" /> },
        ]}
      />
    </div>
  );
}
