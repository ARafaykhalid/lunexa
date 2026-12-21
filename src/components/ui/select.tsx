"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  Select as SelectPrimitive,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue as SelectValuePrimitive,
  SelectPortal,
  SelectContent as SelectContentPrimitive,
  SelectOption as SelectOptionPrimitive,
  type SelectProps as SelectPrimitiveProps,
} from "@toloxia-beta/react-primitives";
import { cx } from "./cx";
import { inputClasses } from "./input";
import { surfaceMotion } from "./overlay";

export interface SelectOptionData {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectPrimitiveProps, "children"> {
  options: readonly SelectOptionData[];
  /** Shown while nothing is selected. */
  placeholder?: string;
  /** Sizes the trigger. */
  className?: string;
  /** Paints the danger border and sets `aria-invalid`. */
  invalid?: boolean;
  /** Names the select when it has no `Field` label. */
  "aria-label"?: string;
}

export const selectContentClasses = () =>
  cx(
    "z-50 max-h-72 min-w-44 overflow-y-auto rounded-md border border-border bg-overlay p-1 text-fg shadow-popover outline-none",
    surfaceMotion,
  );

const optionClasses =
  "flex h-8 w-full cursor-default items-center rounded-sm px-2 text-left text-dense text-fg outline-none hover:bg-fg/6 focus:bg-fg/6 aria-selected:font-medium aria-disabled:cursor-not-allowed aria-disabled:opacity-55";

/**
 * One choice from a short list, in a styled listbox: arrows move, Enter picks,
 * Escape cancels. Inside a `Field` the label and error reach the trigger.
 */
export function Select({
  options,
  placeholder = "Select…",
  className,
  invalid = false,
  "aria-label": ariaLabel,
  ...rest
}: SelectProps) {
  return (
    <SelectPrimitive
      // Options register their labels only once the popup has mounted; without this the
      // trigger stays blank until the first open.
      getOptionLabel={(value) => {
        const option = options.find((item) => item.value === value);
        return typeof option?.label === "string" ? option.label : undefined;
      }}
      {...rest}
    >
      <SelectTriggerPrimitive
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className={inputClasses(
          cx(
            "flex items-center justify-between gap-2 text-left aria-expanded:border-border-emphasis",
            "aria-disabled:cursor-not-allowed aria-disabled:opacity-55 [&>span]:truncate",
            className,
          ),
        )}
      >
        {/* The text is rendered here: a function-form render is not handed the part's children. */}
        <SelectValuePrimitive
          render={(props, state) => (
            <span
              {...props}
              className={state.value === null ? "text-fg-muted" : undefined}
            >
              {state.value ?? placeholder}
            </span>
          )}
        />
        <ChevronDown
          aria-hidden="true"
          className="size-3.5 shrink-0 text-fg-muted"
        />
      </SelectTriggerPrimitive>
      <SelectPortal>
        <SelectContentPrimitive
          className={selectContentClasses()}
          // Enter and Space commit from the popup's own key handler, which then moves
          // focus to the trigger. Left to the browser, the key's default click would land
          // on that freshly focused trigger and open the list again.
          onKeyDownCapture={(event) => {
            if (event.key === "Enter" || event.key === " ")
              event.preventDefault();
          }}
        >
          {options.map((option) => (
            <SelectOptionPrimitive
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className={optionClasses}
            >
              {option.label}
            </SelectOptionPrimitive>
          ))}
        </SelectContentPrimitive>
      </SelectPortal>
    </SelectPrimitive>
  );
}
