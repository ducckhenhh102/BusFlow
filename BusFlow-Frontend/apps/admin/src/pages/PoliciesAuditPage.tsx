import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, History, Search, ShieldCheck, User } from 'lucide-react';
import { apiClient, formatVietnamDateTime, StatusBadge } from '@busflow/ui';

const POLICY_META: Record<string, { title: string; description: string }> = {
  HUY_DOI_VE: {
    title: 'Hủy & Đổi vé',
    description: 'Mức phí hủy theo khung giờ và giới hạn số lần đổi vé',
  },
  GIU_GHE: {
    title: 'Giữ ghế tạm thời',
    description: 'Thời gian giữ chỗ trước khi tự động nhả ghế',
  },
  NGHI_TAI_XE: {
    title: 'Thời gian nghỉ tài xế',
    description: 'Khoảng nghỉ tối thiểu giữa hai chuyến liên tiếp',
  },
  TICH_DIEM: {
    title: 'Tích điểm & Đổi thưởng',
    description: 'Tỷ lệ tích lũy và giới hạn quy đổi điểm khách hàng',
  },
  TANG_CUONG_XE: {
    title: 'Tăng cường phương tiện',
    description: 'Ngưỡng tỷ lệ lấp đầy kích hoạt cảnh báo tăng chuyến',
  },
};

function renderPolicyDetails(loai: string, json: any): string[] {
  if (!json || typeof json !== 'object') return [];
  if (loai === 'HUY_DOI_VE') {
    const items: string[] = [];
    if (Array.isArray(json.tiers)) {
      json.tiers.forEach((t: any) => {
        items.push(`Trước ≥ ${t.minHours}h: phí ${t.feePercent}%`);
      });
    }
    if (json.maxReschedulesPerTicket !== undefined) {
      items.push(`Đổi tối đa: ${json.maxReschedulesPerTicket} lần/vé`);
    }
    if (json.minHoursBeforeDeparture !== undefined) {
      items.push(`Khóa hủy/đổi trước giờ chạy: ${json.minHoursBeforeDeparture}h`);
    }
    return items;
  }
  if (loai === 'GIU_GHE' && json.ttlSeconds !== undefined) {
    const mins = Math.round(Number(json.ttlSeconds) / 60);
    return [`Thời gian giữ ghế: ${mins} phút (${json.ttlSeconds} giây)`];
  }
  if (loai === 'NGHI_TAI_XE' && json.minRestHours !== undefined) {
    return [`Nghỉ tối thiểu giữa 2 chuyến: ${json.minRestHours} giờ`];
  }
  if (loai === 'TICH_DIEM') {
    const items: string[] = [];
    if (json.earnPerVnd) items.push(`1 điểm / ${Number(json.earnPerVnd).toLocaleString('vi-VN')} đ`);
    if (json.vndPerPoint) items.push(`1 điểm = ${Number(json.vndPerPoint).toLocaleString('vi-VN')} đ`);
    if (json.maxRedeemPercent) items.push(`Dùng tối đa: ${json.maxRedeemPercent}% giá trị đơn`);
    return items;
  }
  if (loai === 'TANG_CUONG_XE' && json.occupancyThresholdPercent !== undefined) {
    return [`Ngưỡng kích hoạt tăng cường: ${json.occupancyThresholdPercent}% lấp đầy`];
  }
  return Object.entries(json).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
}

function getActionTone(action: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (action.startsWith('CREATE') || action.startsWith('APPROVE')) return 'success';
  if (action.startsWith('SWAP') || action.startsWith('RECONCILE') || action.startsWith('UPDATE') || action.startsWith('ASSIGN')) return 'warning';
  if (action.startsWith('DELETE') || action.startsWith('CANCEL') || action.startsWith('REJECT')) return 'danger';
  return 'neutral';
}

const ENTITY_QUICK_FILTERS = [
  { label: 'Tất cả', value: '' },
  { label: 'Chuyến xe', value: 'ChuyenXe' },
  { label: 'Tuyến đường', value: 'TuyenDuong' },
  { label: 'Phương tiện', value: 'Xe' },
  { label: 'Chính sách', value: 'ChinhSachHeThong' },
];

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

  const auditItems = auditData?.items ?? [];

  return (
    <div className="space-y-6 min-w-0">
      {/* POLICIES SECTION */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">Chính sách hệ thống (Versioned)</h2>
              <p className="text-xs text-slate-500">Cấu hình quy tắc vận hành đang có hiệu lực trên toàn hệ thống</p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500 shrink-0">
            {policies.length} chính sách
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {policies.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Chưa có chính sách hệ thống nào được cấu hình.
            </div>
          ) : (
            policies.map((p) => {
              const meta = POLICY_META[p.loaiChinhSach];
              const details = renderPolicyDetails(p.loaiChinhSach, p.cauHinhJson);
              return (
                <div
                  key={p.maChinhSach}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-sky-50/30 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {meta ? meta.title : p.loaiChinhSach}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[11px] font-medium">
                        {p.maHieu}
                      </span>
                      {meta && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {p.loaiChinhSach}
                        </span>
                      )}
                    </div>

                    {meta && (
                      <p className="text-xs text-slate-500">{meta.description}</p>
                    )}

                    {details.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {details.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-sky-50/80 border border-sky-100 text-xs font-medium text-sky-900 break-words max-w-full"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 sm:pt-0.5">
                    <StatusBadge
                      label={p.trangThai === 'HIEU_LUC' ? 'Hiệu lực' : p.trangThai}
                      tone={p.trangThai === 'HIEU_LUC' ? 'success' : 'neutral'}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* AUDIT LOG SECTION */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Nhật ký kiểm toán (Read-Only Audit Log)</h3>
                <p className="text-xs text-slate-500">Ghi nhận tự động mọi thay đổi quan trọng, không thể chỉnh sửa</p>
              </div>
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Lọc đối tượng (vd: ChuyenXe)"
                className="w-full border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                value={doiTuong}
                onChange={(e) => setDoiTuong(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ENTITY_QUICK_FILTERS.map((f) => {
              const active = doiTuong === f.value;
              return (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => setDoiTuong(f.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {auditItems.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
              <FileText className="w-5 h-5 text-slate-300" />
              <span>Không có bản ghi kiểm toán nào phù hợp.</span>
            </div>
          ) : (
            auditItems.map((l: any) => (
              <div
                key={l.maLog}
                className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <StatusBadge label={l.hanhDong} tone={getActionTone(l.hanhDong || '')} />
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px]">
                    {l.doiTuong}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <User className="w-3 h-3 text-slate-400" />
                    <span className="font-medium">{l.nguoiDung?.tenDangNhap || 'system'}</span>
                  </span>
                </div>
                <div className="text-slate-400 tabular-nums shrink-0">
                  {l.thoiGian ? formatVietnamDateTime(l.thoiGian) : ''}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
