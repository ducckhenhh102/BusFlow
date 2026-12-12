import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, formatVietnamDateTime } from '@busflow/ui';

export function PoliciesAuditPage() {
  const [doiTuong, setDoiTuong] = useState('');
  const { data: policies = [] } = useQuery<any[]>({
    queryKey: ['policies'],
    queryFn: async () => (await apiClient.get('/api/v1/policies')).data,
  });
  const { data: auditData } = useQuery<any>({
    queryKey: ['audit-logs', doiTuong],
    queryFn: async () =>
      (await apiClient.get('/api/v1/audit-logs', { params: doiTuong ? { doiTuong } : {} })).data,
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border p-5 space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Chính sách hệ thống (Versioned)</h2>
        <div className="divide-y text-sm">
          {policies.map((p) => (
            <div key={p.maChinhSach} className="py-2 flex justify-between">
              <div>
                <strong>{p.loaiChinhSach}</strong> ({p.maHieu}) — <code>{JSON.stringify(p.cauHinhJson)}</code>
              </div>
              <span className="text-xs font-semibold text-blue-700">{p.trangThai}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Nhật ký kiểm toán (Read-Only Audit Log)</h3>
          <input
            placeholder="Lọc theo đối tượng (vd: ChinhSachHeThong)"
            className="border rounded px-3 py-1 text-xs"
            value={doiTuong}
            onChange={(e) => setDoiTuong(e.target.value)}
          />
        </div>
        <div className="divide-y text-xs">
          {(auditData?.items ?? []).map((l: any) => (
            <div key={l.maLog} className="py-2 flex justify-between">
              <div>
                <strong>{l.hanhDong}</strong> [{l.doiTuong}] — {l.nguoiDung?.tenDangNhap || 'system'}
              </div>
              <div className="text-slate-500">{l.thoiGian ? formatVietnamDateTime(l.thoiGian) : ''}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
