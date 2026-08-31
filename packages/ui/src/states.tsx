import type { ReactNode } from "react";

import { Button } from "./button";
import { cn } from "./lib/cn";
import { Skeleton } from "./skeleton";

interface StateProps {
  readonly action?: ReactNode;
  readonly className?: string;
  readonly description: string;
  readonly icon?: ReactNode;
  readonly title: string;
}

export function EmptyState({ action, className, description, icon, title }: StateProps) {
  return (
    <div className={cn("ui-state", "ui-state--empty", className)}>
      <span className="ui-state__icon" aria-hidden="true">{icon ?? "◇"}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? <div className="ui-state__action">{action}</div> : null}
    </div>
  );
}

export function LoadingState({
  className,
  description = "Menyiapkan data terbaru untuk Anda.",
  title = "Memuat dashboard…",
}: Partial<Omit<StateProps, "action" | "icon">>) {
  return (
    <div className={cn("ui-state", "ui-state--loading", className)} role="status">
      <span className="sr-only">{title}</span>
      <div className="ui-state__skeleton-grid" aria-hidden="true">
        <Skeleton height="7rem" />
        <Skeleton height="7rem" />
        <Skeleton height="7rem" />
      </div>
      <p>{description}</p>
    </div>
  );
}

interface ErrorStateProps extends StateProps {
  readonly onRetry?: () => void;
}

export function ErrorState({
  action,
  className,
  description,
  icon,
  onRetry,
  title,
}: ErrorStateProps) {
  return (
    <div className={cn("ui-state", "ui-state--error", className)} role="alert">
      <span className="ui-state__icon" aria-hidden="true">{icon ?? "!"}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ?? (onRetry ? <Button onClick={onRetry}>Coba lagi</Button> : null)}
    </div>
  );
}
