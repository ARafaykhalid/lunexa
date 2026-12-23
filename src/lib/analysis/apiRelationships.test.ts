import { expect, it } from "vitest";
import { buildApiRelationships } from "./apiRelationships";

it("resolves literal calls to retained static and dynamic Next route files with source lines", () => {
  const edges = buildApiRelationships([
    { path: "src/client.ts", content: 'fetch("/api/users");\nrequest(\'/api/users/42?full=1\');\nfetch(`/api`);' },
    { path: "src/app/api/users/route.ts", content: "export function GET() {}" },
    { path: "src/app/api/users/[id]/route.ts", content: "export function GET() {}" },
    { path: "src/app/api/route.ts", content: "export function GET() {}" },
  ]);
  expect(edges).toEqual([
    { from: "src/client.ts", to: "src/app/api/users/route.ts", line: 1, path: "/api/users" },
    { from: "src/client.ts", to: "src/app/api/users/[id]/route.ts", line: 2, path: "/api/users/42" },
    { from: "src/client.ts", to: "src/app/api/route.ts", line: 3, path: "/api" },
  ]);
});
it("ignores comments, strings, interpolated paths, excluded files, and ambiguous routes", () => {
  const files = [
    { path: "src/a.ts", content: '// fetch("/api/user")\n/*\nfetch("/api/user")\n*/\nconst text = \'fetch("/api/user")\';\nconst regex = /fetch("\\/api\\/user")/;\nfetch(`/api/${id}`);\nfetch("/api/user" + id);\nfetch("https://example.com/api/user");\nfetch("/api/user");' },
    { path: "apps/a/src/app/api/user/route.ts", content: "" },
    { path: "apps/b/src/app/api/user/route.ts", content: "" },
    { path: "src/app/api/hidden/route.ts", excluded: "sensitive" },
    { path: "src/app/api/secret/route.ts", excluded: "sensitive", content: "" },
    { path: "../src/app/api/escape/route.ts", content: "" },
    { path: "other.ts", content: 'fetch("/api/secret"); fetch("/api/escape");' },
  ];
  expect(buildApiRelationships(files)).toEqual([]);
});
it("prefers exact static paths, supports pages routes, and does not invent absent routes", () => {
  const edges = buildApiRelationships([
    { path: "client.ts", content: 'fetch("/api/items/new");\nfetch("/api/items/other");\nfetch("/api/missing");' },
    { path: "pages/api/items/new.ts", content: "" },
    { path: "pages/api/items/[id].ts", content: "" },
    { path: "pages/api/other.ts", excluded: "sensitive" },
  ]);
  expect(edges.map(({ to }) => to)).toEqual(["pages/api/items/new.ts", "pages/api/items/[id].ts"]);
});
