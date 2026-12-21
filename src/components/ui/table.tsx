import type { ComponentProps } from "react";
import { cx } from "./cx";

export function Table({ className, ...rest }: ComponentProps<"table">) {
  return <table className={cx("w-full border-collapse text-dense", className)} {...rest} />;
}

export function THead({ className, ...rest }: ComponentProps<"thead">) {
  return <thead className={cx("text-fg-muted", className)} {...rest} />;
}

export function TBody({ className, ...rest }: ComponentProps<"tbody">) {
  return <tbody className={className} {...rest} />;
}

export function TR({ className, ...rest }: ComponentProps<"tr">) {
  return (
    <tr
      className={cx(
        "border-b border-border-subtle transition-colors duration-150 hover:bg-surface-raised",
        className,
      )}
      {...rest}
    />
  );
}

export function TH({ className, ...rest }: ComponentProps<"th">) {
  return (
    <th
      className={cx("h-8 px-3 text-left text-2xs font-medium whitespace-nowrap", className)}
      {...rest}
    />
  );
}

export function TD({ className, ...rest }: ComponentProps<"td">) {
  return <td className={cx("px-3 py-1.5 align-middle", className)} {...rest} />;
}
