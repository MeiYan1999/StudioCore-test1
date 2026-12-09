import { formatVnd } from "@/lib/utils";

type Row = { month: string; income: number; expense: number };

/** Plain SVG grouped bars: thu (accent) vs chi (grey) per month. */
export function RevenueChart({ rows }: { rows: Row[] }) {
  const max = Math.max(...rows.flatMap((row) => [row.income, row.expense]), 1);
  const height = 160;
  const group = Math.max(72, Math.floor(560 / Math.max(rows.length, 1)));
  const width = rows.length * group + 8;
  const gridlines = [0.25, 0.5, 0.75, 1];
  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height + 22}`}
        role="img"
        aria-label="Biểu đồ thu và chi theo tháng"
        className="w-full"
        style={{ maxHeight: 220 }}
      >
        {gridlines.map((line) => (
          <line key={line} x1="0" x2={width} y1={height - line * height} y2={height - line * height} stroke="var(--rule)" strokeDasharray="3 4" />
        ))}
        <line x1="0" x2={width} y1={height} y2={height} stroke="var(--rule)" />
        {rows.map((row, index) => {
          const x = 8 + index * group;
          const incomeHeight = (row.income / max) * height;
          const expenseHeight = (row.expense / max) * height;
          return (
            <g key={row.month}>
              <title>{`${row.month}: thu ${formatVnd(row.income)}, chi ${formatVnd(row.expense)}`}</title>
              <rect x={x + (group - 62) / 2} y={height - incomeHeight} width="26" height={incomeHeight} rx="2" fill="var(--chart-1)" />
              <rect x={x + (group - 62) / 2 + 30} y={height - expenseHeight} width="26" height={expenseHeight} rx="2" fill="var(--control)" />
              <text x={x + group / 2} y={height + 15} textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
                {row.month.slice(5)}/{row.month.slice(2, 4)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-1)]" aria-hidden="true" />
          Thu
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--control)]" aria-hidden="true" />
          Chi
        </span>
      </figcaption>
    </figure>
  );
}
