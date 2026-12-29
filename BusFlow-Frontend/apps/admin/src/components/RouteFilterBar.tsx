import React from 'react';

interface RouteFilterBarProps {
  routeCodes: string[];
  selected: string;
  onSelect: (code: string) => void;
  counts?: Record<string, number>;
  totalCount?: number;
}

export function RouteFilterBar({
  routeCodes,
  selected,
  onSelect,
  counts,
  totalCount,
}: RouteFilterBarProps) {
  if (routeCodes.length <= 1) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo tuyến đường">
      <button
        type="button"
        onClick={() => onSelect('ALL')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
          selected === 'ALL'
            ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <span>Tất cả tuyến</span>
        {typeof totalCount === 'number' && (
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
              selected === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {totalCount}
          </span>
        )}
      </button>
      {routeCodes.map((code) => {
        const isSelected = selected === code;
        const count = counts?.[code];
        return (
          <button
            key={code}
            type="button"
            onClick={() => onSelect(code)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
              isSelected
                ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>{code}</span>
            {typeof count === 'number' && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
