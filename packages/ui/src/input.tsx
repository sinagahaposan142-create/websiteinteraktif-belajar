import { forwardRef, useId, type InputHTMLAttributes } from "react";

import { cn } from "./lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly error?: string;
  readonly hint?: string;
  readonly label?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, error, hint, id, label, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = error || hint ? `${inputId}-description` : undefined;

  return (
    <label className="ui-field" htmlFor={inputId}>
      {label ? <span className="ui-field__label">{label}</span> : null}
      <input
        {...props}
        ref={ref}
        id={inputId}
        className={cn("ui-input", error && "ui-input--error", className)}
        aria-describedby={descriptionId}
        aria-invalid={error ? true : undefined}
      />
      {error || hint ? (
        <span
          id={descriptionId}
          className={cn("ui-field__hint", error && "ui-field__hint--error")}
        >
          {error ?? hint}
        </span>
      ) : null}
    </label>
  );
});
