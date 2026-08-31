import type { HTMLAttributes } from "react";

import { cn } from "./lib/cn";

export interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  readonly label?: string;
  readonly showValue?: boolean;
  readonly tone?: "primary" | "success" | "warning";
  readonly value: number;
}

export function Progress({
  className,
  label,
  showValue = true,
  tone = "primary",
  value,
  ...props
}: ProgressProps) {
  const boundedValue = Math.min(100, Math.max(0, value));
  return (
    <div {...props} className={cn("ui-progress-group", className)}>
      {label || showValue ? (
        <div className="ui-progress__meta">
          {label ? <span>{label}</span> : <span />}
          {showValue ? <strong>{Math.round(boundedValue)}%</strong> : null}
        </div>
      ) : null}
      <div
        className="ui-progress"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={boundedValue}
      >
        <span
          className={cn("ui-progress__bar", `ui-progress__bar--${tone}`)}
          style={{ width: `${boundedValue}%` }}
        />
      </div>
    </div>
  );
}
