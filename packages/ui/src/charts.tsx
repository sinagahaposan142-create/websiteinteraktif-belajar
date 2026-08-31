import { useId } from "react";

import { cn } from "./lib/cn";

/**
 * Dependency-free SVG charts. They render whatever data they are given and show
 * an explicit empty state for no data — they never fabricate values. Both are
 * presentational: all aggregation happens server-side in the analytics layer.
 */

export interface ChartDatum {
  readonly label: string;
  readonly value: number;
}

interface ChartBaseProps {
  readonly ariaLabel: string;
  readonly className?: string;
  readonly data: readonly ChartDatum[];
  readonly emptyLabel?: string;
  /** Fixed max for the value axis; defaults to the data max (min 1). */
  readonly max?: number;
  readonly unit?: string;
}

function resolveMax(data: readonly ChartDatum[], max?: number): number {
  if (max !== undefined) {
    return Math.max(1, max);
  }
  return Math.max(1, ...data.map((datum) => datum.value));
}

function EmptyChart({ label }: { readonly label: string }) {
  return (
    <div className="ui-chart-empty" role="img" aria-label={label}>
      {label}
    </div>
  );
}

export function BarChart({
  ariaLabel,
  className,
  data,
  emptyLabel = "Belum ada data untuk ditampilkan",
  max,
  unit = "",
}: ChartBaseProps) {
  if (data.length === 0) {
    return <EmptyChart label={emptyLabel} />;
  }
  const axisMax = resolveMax(data, max);
  return (
    <div className={cn("ui-chart", "ui-bar-chart", className)} role="img" aria-label={ariaLabel}>
      {data.map((datum) => {
        const heightPercent = Math.min(100, (datum.value / axisMax) * 100);
        return (
          <div className="ui-bar-chart__col" key={`${datum.label}-${datum.value}`}>
            <div className="ui-bar-chart__track">
              <div
                className="ui-bar-chart__bar"
                style={{ height: `${heightPercent}%` }}
                title={`${datum.label}: ${datum.value}${unit}`}
              />
            </div>
            <span className="ui-bar-chart__value">{`${datum.value}${unit}`}</span>
            <span className="ui-bar-chart__label">{datum.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function LineChart({
  ariaLabel,
  className,
  data,
  emptyLabel = "Belum ada data untuk ditampilkan",
  max,
  unit = "",
}: ChartBaseProps) {
  const gradientId = useId();
  if (data.length === 0) {
    return <EmptyChart label={emptyLabel} />;
  }
  const axisMax = resolveMax(data, max);
  const width = 100;
  const height = 40;
  const step = data.length > 1 ? width / (data.length - 1) : 0;
  const points = data.map((datum, index) => {
    const x = data.length > 1 ? index * step : width / 2;
    const y = height - Math.min(height, (datum.value / axisMax) * height);
    return { x, y };
  });
  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const areaPath = `${linePath} L${points[points.length - 1]?.x ?? 0},${height} L${points[0]?.x ?? 0},${height} Z`;

  return (
    <div className={cn("ui-chart", "ui-line-chart", className)} role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--ui-color-primary)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--ui-color-primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={linePath}
          fill="none"
          stroke="var(--ui-color-primary)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="ui-line-chart__axis">
        <span>{data[0]?.label}</span>
        {data.length > 1 ? <span>{data[data.length - 1]?.label}</span> : null}
      </div>
      <span className="sr-only">{`${data[data.length - 1]?.value ?? 0}${unit}`}</span>
    </div>
  );
}
