import type { ReactNode } from "react";

interface StatusBadgeProps {
  readonly children: ReactNode;
  readonly tone?: "neutral" | "positive";
}

export function StatusBadge({ children, tone = "neutral" }: StatusBadgeProps) {
  return <span className={`status-badge status-badge--${tone}`}>{children}</span>;
}
