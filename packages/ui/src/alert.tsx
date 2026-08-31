import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "./lib/cn";

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly title?: string;
  readonly tone?: "info" | "success" | "warning" | "danger";
}

export function Alert({ children, className, title, tone = "info", ...props }: AlertProps) {
  return (
    <div
      {...props}
      className={cn("ui-alert", `ui-alert--${tone}`, className)}
      role={tone === "danger" ? "alert" : "status"}
    >
      <span className="ui-alert__icon" aria-hidden="true">
        {tone === "success" ? "✓" : tone === "warning" ? "!" : tone === "danger" ? "×" : "i"}
      </span>
      <div>
        {title ? <strong className="ui-alert__title">{title}</strong> : null}
        <div className="ui-alert__body">{children}</div>
      </div>
    </div>
  );
}
