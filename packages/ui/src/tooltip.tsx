import { useId, type ReactNode } from "react";

export interface TooltipProps {
  readonly children: ReactNode;
  readonly content: ReactNode;
  readonly position?: "top" | "bottom";
}

export function Tooltip({ children, content, position = "top" }: TooltipProps) {
  const id = useId();
  return (
    <span className="ui-tooltip" aria-describedby={id} tabIndex={0}>
      {children}
      <span id={id} role="tooltip" className={`ui-tooltip__content ui-tooltip__content--${position}`}>
        {content}
      </span>
    </span>
  );
}
