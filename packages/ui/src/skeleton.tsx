import type { HTMLAttributes } from "react";

import { cn } from "./lib/cn";

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  readonly height?: string;
  readonly radius?: string;
  readonly width?: string;
}

export function Skeleton({ className, height, radius, width, style, ...props }: SkeletonProps) {
  return (
    <span
      {...props}
      aria-hidden="true"
      className={cn("ui-skeleton", className)}
      style={{ ...style, borderRadius: radius, height, width }}
    />
  );
}
