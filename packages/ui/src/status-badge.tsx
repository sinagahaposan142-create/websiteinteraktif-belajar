import type { ReactNode } from "react";

import { Badge } from "./badge";

interface StatusBadgeProps {
  readonly children: ReactNode;
  readonly tone?: "neutral" | "positive";
}

/** @deprecated Use the more flexible Badge component. */
export function StatusBadge({ children, tone = "neutral" }: StatusBadgeProps) {
  return <Badge tone={tone === "positive" ? "success" : "neutral"}>{children}</Badge>;
}
