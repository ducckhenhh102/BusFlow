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
      ? 'bg-rose-500 text-white hover:bg-rose-600 focus:ring-rose-400/40'
      : variant === 'accent'
        ? 'bg-sky-600 text-white hover:bg-sky-700 shadow-sm shadow-sky-600/15 focus:ring-sky-400/40'
        : variant === 'secondary'
          ? 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 focus:ring-slate-300/60'
          : variant === 'ghost'
            ? 'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:ring-slate-300/60'
            : 'bg-sky-600 text-white hover:bg-sky-700 shadow-sm shadow-sky-600/15 focus:ring-sky-400/40';
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-45 disabled:cursor-not-allowed ${styles} ${className}`}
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
      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
        : tone === 'danger'
          ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
          : 'bg-slate-100 text-slate-600 border border-slate-200/70';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>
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
    <div className="overflow-x-auto border border-slate-200/80 rounded-2xl bg-white shadow-xs">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50/80 border-b border-slate-200/80">
          <tr>
            {columns.map((c) => (
              <th
                key={c.header}
                className="text-left px-4 py-3 text-xs font-semibold text-slate-500"
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-slate-400">
                Chưa có dữ liệu hiển thị
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-sky-50/40 transition-colors">
                {columns.map((c) => (
                  <td key={c.header} className="px-4 py-3.5 text-slate-700 align-middle">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200/80 w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <h3 className="text-base font-semibold text-slate-800">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
          >
            Đóng
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
