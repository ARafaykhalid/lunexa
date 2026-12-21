"use client";

import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { cx } from "./cx";
import { Input, type InputProps } from "./input";
import { IconButton } from "./button";

export interface SearchFieldProps extends Omit<InputProps, "type" | "className" | "onClear"> {
  className?: string;
  onClear?: () => void;
}

/**
 * A text field with a search glyph and a clear button. Works controlled or
 * uncontrolled: clearing goes through the prototype's value setter (React's
 * own setter would hide the change) and an `input` event, so React reports
 * it to `onChange` either way.
 */
export function SearchField({ className, onClear, onChange, ...rest }: SearchFieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [local, setLocal] = useState(rest.value ?? rest.defaultValue ?? "");
  const value = rest.value ?? local;

  return (
    <div ref={ref} className={cx("relative", className)}>
      <Input
        {...rest}
        type="search"
        onChange={(event) => {
          setLocal(event.target.value);
          onChange?.(event);
        }}
        className="pl-8 pr-8 [&::-webkit-search-cancel-button]:appearance-none"
      />
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-fg-muted"
      />
      {value ? (
        <IconButton
          label="Clear search"
          variant="ghost"
          size="sm"
          className="absolute top-1/2 right-0.5 -translate-y-1/2"
          onClick={() => {
            const input = ref.current?.querySelector("input");
            if (!(input instanceof HTMLInputElement)) return;
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
            onClear?.();
          }}
        >
          <X className="size-3.5" aria-hidden="true" />
        </IconButton>
      ) : null}
    </div>
  );
}
