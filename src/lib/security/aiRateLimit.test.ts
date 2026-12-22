import { expect, it, vi } from "vitest";
import { createAiRateLimiter } from "./aiRateLimit";
it("isolates workspace budgets while retaining a shared IP limit and expires both", () => {
  vi.useFakeTimers();
  try {
    const limited = createAiRateLimiter();
    for (let i = 0; i < 10; i++) expect(limited("workspace:a", 10)).toBe(false);
    expect(limited("workspace:a", 10)).toBe(true);
    expect(limited("workspace:b", 10)).toBe(false);
    for (let i = 0; i < 100; i++) expect(limited("ip:shared", 100)).toBe(false);
    expect(limited("ip:shared", 100)).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(limited("workspace:a", 10)).toBe(false);
    expect(limited("ip:shared", 100)).toBe(false);
  } finally { vi.useRealTimers(); }
});
it("bounds limiter memory and fails closed until old keys expire", () => {
  vi.useFakeTimers();
  try {
    const limited = createAiRateLimiter(1);
    expect(limited("first", 10)).toBe(false);
    expect(limited("second", 10)).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(limited("second", 10)).toBe(false);
  } finally { vi.useRealTimers(); }
});
