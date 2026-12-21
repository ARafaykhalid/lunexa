import { describe, expect, it } from "vitest";
import { cx } from "./cx";

describe("cx", () => {
  it("keeps a font size next to a text colour, custom sizes included", () => {
    expect(cx("text-accent-fg text-dense")).toBe("text-accent-fg text-dense");
    expect(cx("text-danger text-2xs")).toBe("text-danger text-2xs");
  });

  it("lets a later class replace the earlier one it conflicts with", () => {
    expect(cx("px-3 px-4")).toBe("px-4");
    expect(cx("text-dense", "text-xs")).toBe("text-xs");
  });

  it("drops falsey and unknown-class noise", () => {
    expect(cx("h-8", false, undefined, "h-9")).toBe("h-9");
  });
});
