import { expect, it } from "vitest";
import { streamedClaims } from "./answer";
const context = [{ path: "src/a.ts", startLine: 2, endLine: 4, text: "source" }];
it("streams only complete claims with citations in supplied excerpts", () => {
  const seen = new Set<number>();
  const prefix = '{"claims":[{"text":"Supported","citations":[{"path":"src/a.ts","startLine":2,"endLine":3}]}';
  expect(streamedClaims(prefix.slice(0, -1), context, seen)).toEqual([]);
  expect(streamedClaims(prefix, context, seen)).toEqual([{ text: "Supported", citations: [{ path: "src/a.ts", startLine: 2, endLine: 3 }] }]);
  expect(streamedClaims(prefix, context, seen)).toEqual([]);
  const next = `${prefix},{"text":"Unsupported","citations":[{"path":"invented.ts","startLine":1,"endLine":1}]}]}`;
  expect(streamedClaims(next, context, seen)).toEqual([]);
});
it("does not emit malformed or truncated claims", () => {
  expect(streamedClaims('{"claims":[{"text":"x","citations":[{"path":"src/a.ts","startLine":2,"endLine":5}]}', context, new Set())).toEqual([]);
  expect(streamedClaims('{"claims":[{"text":"x","citations":[]', context, new Set())).toEqual([]);
});
