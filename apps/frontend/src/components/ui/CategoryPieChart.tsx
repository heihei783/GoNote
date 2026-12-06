export interface PieSlice {
  name: string;
  cents: number;
  color: string;
}

interface CategoryPieChartProps {
  title: string;
  emptyText: string;
  totalLabel: string;
  slices: PieSlice[];
  formatCents: (cents: number) => string;
}

export const CategoryPieChart = ({
  title,
  emptyText,
  totalLabel,
  slices,
  formatCents,
}: CategoryPieChartProps) => {
  const total = slices.reduce((sum, s) => sum + s.cents, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  if (total <= 0 || slices.length === 0) {
    return (
      <div className="rounded-2xl border border-border-light dark:border-white/10 bg-gray-50/70 dark:bg-[#241E4E]/50 p-4 flex flex-col items-center justify-center min-h-[168px] text-center">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 mb-1">{title}</span>
        <span className="text-xs text-gray-400">{emptyText}</span>
      </div>
    );
  }

  const arcs = slices.reduce<Array<PieSlice & { dash: number; offset: number; pct: number }>>(
    (acc, s) => {
      const prevFraction = acc.reduce((sum, item) => sum + item.cents / total, 0);
      const fraction = s.cents / total;
      acc.push({
        ...s,
        dash: Math.max(fraction * circumference, 0.5),
        offset: -prevFraction * circumference,
        pct: Math.round(fraction * 1000) / 10,
      });
      return acc;
    },
    [],
  );

  return (
    <div className="rounded-2xl border border-border-light dark:border-white/10 bg-gray-50/70 dark:bg-[#241E4E]/50 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-800 dark:text-gray-100">{title}</span>
        <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
          {totalLabel}: ¥{formatCents(total)}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="transparent"
              stroke="rgba(148,163,184,0.16)"
              strokeWidth="16"
            />
            {arcs.map((s) => (
              <circle
                key={s.name}
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke={s.color}
                strokeWidth="16"
                strokeDasharray={`${s.dash} ${circumference}`}
                strokeDashoffset={s.offset}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-[10px] text-gray-400">{slices.length} 类</span>
            <span className="text-[11px] font-bold text-gray-900 dark:text-white">
              ¥{formatCents(total)}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5 max-h-28 overflow-y-auto pr-1">
          {arcs.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate text-gray-700 dark:text-gray-200">{s.name}</span>
              </div>
              <span className="shrink-0 font-medium text-gray-600 dark:text-gray-300">
                {s.pct}% · ¥{formatCents(s.cents)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
