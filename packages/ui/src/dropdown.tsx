import type { ButtonHTMLAttributes, DetailsHTMLAttributes, ReactNode } from "react";

import { cn } from "./lib/cn";

export interface DropdownProps extends DetailsHTMLAttributes<HTMLDetailsElement> {
  readonly align?: "start" | "end";
  readonly children: ReactNode;
  readonly trigger: ReactNode;
}

/** Native disclosure dropdown; intentionally does not claim ARIA menu semantics. */
export function Dropdown({ align = "end", children, className, trigger, ...props }: DropdownProps) {
  return (
    <details {...props} className={cn("ui-dropdown", className)}>
      <summary className="ui-dropdown__trigger">{trigger}</summary>
      <div className={cn("ui-dropdown__menu", `ui-dropdown__menu--${align}`)}>{children}</div>
    </details>
  );
}

export function DropdownItem({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      className={cn("ui-dropdown__item", className)}
    />
  );
}
