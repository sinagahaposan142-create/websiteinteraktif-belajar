import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "./lib/cn";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly children: ReactNode;
  readonly dot?: boolean;
  readonly tone?: "neutral" | "primary" | "success" | "warning" | "danger" | "info";
}

export function Badge({ children, className, dot = false, tone = "neutral", ...props }: BadgeProps) {
  return (
    <span {...props} className={cn("ui-badge", `ui-badge--${tone}`, className)}>
      {dot ? <span className="ui-badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
