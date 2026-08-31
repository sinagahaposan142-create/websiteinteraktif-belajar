import { forwardRef, useId, type SelectHTMLAttributes } from "react";

import { cn } from "./lib/cn";

export interface SelectOption {
  readonly label: string;
  readonly value: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  readonly error?: string;
  readonly hint?: string;
  readonly label?: string;
  readonly options: readonly SelectOption[];
  readonly placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, error, hint, id, label, options, placeholder, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const descriptionId = error || hint ? `${selectId}-description` : undefined;

  return (
    <label className="ui-field" htmlFor={selectId}>
      {label ? <span className="ui-field__label">{label}</span> : null}
      <span className="ui-select-wrap">
        <select
          {...props}
          ref={ref}
          id={selectId}
          className={cn("ui-select", error && "ui-input--error", className)}
          aria-describedby={descriptionId}
          aria-invalid={error ? true : undefined}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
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
