"use client";

import { useRef, type ComponentProps } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { cx } from "./cx";
import { reducedMotion } from "./motion";

/** The moving bar `Progress` renders while a total is unknown. */
export function ProgressIndeterminate({ className, ...rest }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (reducedMotion() || !ref.current) return;
      gsap.fromTo(
        ref.current.firstElementChild,
        { xPercent: -100 },
        { xPercent: 300, duration: 1.2, ease: "none", repeat: -1 },
      );
    },
    { scope: ref },
  );

  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label="In progress"
      className={cx("h-1.5 w-full overflow-hidden rounded-full bg-border-subtle", className)}
      {...rest}
    >
      <div className="h-full w-1/3 rounded-full bg-accent" />
    </div>
  );
}
