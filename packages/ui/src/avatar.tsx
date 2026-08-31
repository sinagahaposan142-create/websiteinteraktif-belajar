import type { HTMLAttributes } from "react";

import { cn } from "./lib/cn";

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  readonly alt: string;
  readonly size?: "sm" | "md" | "lg" | "xl";
  readonly src?: string;
}

function initials(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function Avatar({ alt, className, size = "md", src, ...props }: AvatarProps) {
  const safeImageUrl = src ? encodeURI(src).replaceAll('"', "%22") : undefined;
  return (
    <span
      {...props}
      className={cn("ui-avatar", `ui-avatar--${size}`, className)}
      role="img"
      aria-label={alt}
    >
      {safeImageUrl ? (
        <span
          className="ui-avatar__image"
          aria-hidden="true"
          style={{ backgroundImage: `url("${safeImageUrl}")` }}
        />
      ) : (
        <span aria-hidden="true">{initials(alt)}</span>
      )}
    </span>
  );
}
