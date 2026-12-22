import { expect, it } from "vitest";
import { branchSchema } from "./branch";
it("accepts normal branch names and rejects invalid Git refs", () => {
  for (const name of ["main", "feature/my-change", "release/1.2"])
    expect(branchSchema.safeParse(name).success).toBe(true);
  for (const name of [
    "../main",
    "feature//x",
    "main.lock",
    "a b",
    "a~b",
    "a\\b",
    "/main",
    "main/",
  ])
    expect(branchSchema.safeParse(name).success).toBe(false);
});
