"use client";

import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

/** Durations in seconds, inside the 120–220 ms band the interface allows. */
export const motion = { fast: 0.12, base: 0.16, slow: 0.2, ease: "power2.out" } as const;

export function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Fades and lifts an element in. Interruptible: a new call overwrites, and styles are cleared after. */
export function enter(el: Element | null, distance = 4): void {
  if (!el || reducedMotion()) return;
  gsap.fromTo(
    el,
    { opacity: 0, y: distance },
    { opacity: 1, y: 0, duration: motion.base, ease: motion.ease, overwrite: true, clearProps: "opacity,transform" },
  );
}

/** Fades an element out, then calls `done` (at once, under reduced motion). */
export function exit(el: Element | null, done: () => void): void {
  if (!el || reducedMotion()) {
    done();
    return;
  }
  gsap.to(el, {
    opacity: 0,
    duration: motion.fast,
    ease: "power2.in",
    overwrite: true,
    onComplete: () => {
      gsap.set(el, { clearProps: "opacity" });
      done();
    },
  });
}
