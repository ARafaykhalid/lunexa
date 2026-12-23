import { expect, it } from "vitest";
import { apiRouteSegments, isApiRoutePath } from "./apiRoute";
it("recognizes root and nested Next API route files consistently", () => {
  expect(isApiRoutePath("app/api/route.ts")).toBe(true);
  expect(apiRouteSegments("src/app/api/route.ts")).toEqual(["api"]);
  expect(apiRouteSegments("src/app/api/(group)/users/[id]/route.ts")).toEqual(["api", "users", "[id]"]);
  expect(apiRouteSegments("pages/api/index.ts")).toEqual(["api"]);
  expect(apiRouteSegments("pages/api/users/[id].ts")).toEqual(["api", "users", "[id]"]);
});
it("rejects unsafe, catch-all and non-route files", () => {
  for (const path of ["../app/api/route.ts", "/app/api/route.ts", "app/api/x/../route.ts", "app/api/[...slug]/route.ts", "app/api/@slot/route.ts", "app/api/users/page.tsx"])
    expect(isApiRoutePath(path)).toBe(false);
});
