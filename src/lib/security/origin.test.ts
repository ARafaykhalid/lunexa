import { expect, it } from "vitest";
import { sameOrigin } from "./origin";
it("rejects browser mutations from another origin", () => {
  expect(
    sameOrigin(
      new Request("http://localhost:3000/api", {
        headers: { origin: "https://evil.example" },
      }),
    ),
  ).toBe(false);
  expect(
    sameOrigin(
      new Request("http://localhost:3000/api", {
        headers: { origin: "http://localhost:3000" },
      }),
    ),
  ).toBe(true);
  expect(sameOrigin(new Request("http://localhost:3000/api"))).toBe(true);
});
