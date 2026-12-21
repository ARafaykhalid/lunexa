import { cx } from "./cx";

/*
 * Class pairs for `data-state`. The primitives keep a closing overlay mounted
 * until the longest CSS animation or transition in its subtree ends, so enter
 * and exit are both declared; GSAP is for motion that code starts.
 *
 * A closing surface can outlast its own exit: a 150 ms hover transition on a
 * button inside holds it about 130 ms longer. Invisible but still on top, it
 * would swallow the click that follows, so it stops taking pointer events the
 * moment it closes.
 */
const closed = "data-[state=closed]:pointer-events-none";

export const fadeMotion = cx(
  "data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out",
  closed,
);
export const surfaceMotion = cx(
  "data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out",
  closed,
);
