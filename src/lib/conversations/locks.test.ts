import { expect, it } from "vitest";
import { acquireConversationLock } from "./locks";
it("serializes same-repository actions inside each workspace without blocking other accounts or legacy work", () => {
  const first = acquireConversationLock("123", "42:browser-a")!;
  expect(acquireConversationLock("123", "42:browser-a")).toBeNull();
  const otherAccount = acquireConversationLock("123", "43:browser-a")!;
  const otherBrowser = acquireConversationLock("123", "42:browser-b")!;
  const legacy = acquireConversationLock("123")!;
  expect(otherAccount).toBeTypeOf("function");
  expect(otherBrowser).toBeTypeOf("function");
  expect(legacy).toBeTypeOf("function");
  expect(acquireConversationLock("123")).toBeNull();
  first();
  const replacement = acquireConversationLock("123", "42:browser-a")!;
  first();
  expect(acquireConversationLock("123", "42:browser-a")).toBeNull();
  replacement(); otherAccount(); otherBrowser(); legacy();
});
