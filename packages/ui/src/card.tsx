import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "./lib/cn";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  readonly children: ReactNode;
  readonly padding?: "none" | "sm" | "md" | "lg";
  readonly variant?: "default" | "soft" | "outlined" | "accent";
}

export function Card({
  children,
  className,
  padding = "md",
  variant = "default",
  ...props
}: CardProps) {
  return (
    <section
      {...props}
      className={cn("ui-card", `ui-card--${variant}`, `ui-card--padding-${padding}`, className)}
    >
      {children}
    </section>
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cn("ui-card__header", className)} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 {...props} className={cn("ui-card__title", className)} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} className={cn("ui-card__description", className)} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cn("ui-card__content", className)} />;
}
