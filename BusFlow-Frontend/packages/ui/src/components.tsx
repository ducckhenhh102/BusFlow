import React from 'react';

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'accent' | 'ghost';
}) {
  const styles =
    variant === 'danger'
      ? 'bg-rose-800 text-white hover:bg-rose-900 focus:ring-rose-700/40'
      : variant === 'accent'
        ? 'bg-[#B58A4A] text-white hover:bg-[#9A7136] focus:ring-[#B58A4A]/40'
        : variant === 'secondary'
          ? 'bg-white text-stone-800 hover:bg-stone-50 border border-stone-300/90 focus:ring-stone-300'
          : variant === 'ghost'
            ? 'bg-transparent text-stone-600 hover:bg-stone-100 hover:text-stone-950 focus:ring-stone-300'
            : 'bg-[#14171F] text-white hover:bg-[#242938] focus:ring-stone-700/40';
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium tracking-wide transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-45 disabled:cursor-not-allowed ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const cls =
    tone === 'success'
      ? 'bg-emerald-50/90 text-emerald-900 border border-emerald-200'
      : tone === 'warning'
        ? 'bg-amber-50/90 text-amber-900 border border-amber-200'
        : tone === 'danger'
          ? 'bg-rose-50/90 text-rose-900 border border-rose-200'
          : 'bg-stone-100 text-stone-700 border border-stone-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
}: {
  columns: { header: string; render: (row: T) => React.ReactNode }[];
  rows: T[];
  rowKey: (row: T) => string;
}) {
  return (
    <div className="overflow-x-auto border border-[#E6E2D8] rounded-xl bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-[#FAF9F6] border-b border-[#E6E2D8]">
          <tr>
            {columns.map((c) => (
              <th
                key={c.header}
                className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-widest text-stone-500"
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-stone-400">
                Chưa có dữ liệu
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-[#FAF9F6] transition-colors">
                {columns.map((c) => (
                  <td key={c.header} className="px-4 py-3.5 text-stone-800 align-middle">
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-[#E6E2D8] w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E2D8] bg-[#FAF9F6]">
          <h3 className="text-base font-semibold text-stone-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition-colors"
          >
            Đóng
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
