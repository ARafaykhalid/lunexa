import { Switch as SwitchPrimitive, type SwitchProps as SwitchPrimitiveProps } from "@toloxia-beta/react-primitives";
import { cx } from "./cx";

/** The primitive renders `<button role="switch" aria-checked>`; the track is the button, the thumb its child. */
export function switchClasses(className?: string): string {
  return cx(
    "group relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border border-transparent",
    "bg-border-emphasis transition-colors duration-150 ease-out-quart hover:bg-fg-muted aria-checked:bg-accent aria-checked:hover:bg-accent-hover",
    "disabled:cursor-not-allowed disabled:opacity-55",
    className,
  );
}

export function switchThumbClasses(className?: string): string {
  return cx(
    "pointer-events-none absolute left-[2px] size-3.5 rounded-full bg-canvas transition-transform duration-150 ease-out-quart",
    "group-aria-checked:translate-x-3.5 group-aria-checked:bg-accent-fg",
    className,
  );
}

export interface SwitchProps extends Omit<SwitchPrimitiveProps, "children"> {
  className?: string;
}

export function Switch({ className, ...rest }: SwitchProps) {
  return (
    <SwitchPrimitive className={switchClasses(className)} {...rest}>
      <span aria-hidden="true" className={switchThumbClasses()} />
    </SwitchPrimitive>
  );
}
