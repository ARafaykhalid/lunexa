import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/storage", () => ({ storage: { get: mocks.get } }));
import { GET as search } from "./route";
import { GET as symbols } from "../symbols/route";

it("applies the path filter before ranking text and symbol matches", async () => {
  mocks.get.mockResolvedValue({
    id: "123",
    fullName: "owner/repo",
    description: null,
    defaultBranch: "main",
    isPrivate: false,
    language: null,
    importedAt: new Date().toISOString(),
    partial: false,
    warnings: [],
    files: [
      { path: "src/one.ts", size: 20, content: "export function hello() {}" },
      { path: "test/two.ts", size: 20, content: "export function hello() {}" },
    ],
  });
  const params = { params: Promise.resolve({ id: "123" }) };
  const url = "http://localhost/api/repositories/123/search?q=hello&path=SRC%2F";
  const text = await (await search(new Request(url), params)).json();
  const declarations = await (await symbols(new Request(url), params)).json();
  expect(text.results.map((result: { path: string }) => result.path)).toEqual(["src/one.ts"]);
  expect(declarations.symbols.map((symbol: { path: string }) => symbol.path)).toEqual(["src/one.ts"]);
  const classes = await (await symbols(new Request(`${url}&kind=class`), params)).json();
  expect(classes.symbols).toEqual([]);
  const functions = await (await symbols(new Request(`${url}&kind=function`), params)).json();
  expect(functions.symbols).toHaveLength(1);
});
