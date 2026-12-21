import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "./cx";

/** An inline spinner, sized by the caller and coloured by the text around it. */
export function Spinner({ className, ...rest }: ComponentProps<"svg">) {
  return <LoaderCircle aria-hidden="true" className={cx("size-3.5 animate-spin", className)} {...rest} />;
}
