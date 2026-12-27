import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("@/lib/github/importRepository", () => ({ importRepository: vi.fn() }));
import { importRepository } from "@/lib/github/importRepository";
import { PublicPreview } from "./publicPreview";

const repository = {
  id: "1", fullName: "sindresorhus/escape-string-regexp", description: null,
  defaultBranch: "master", isPrivate: false, language: null,
  importedAt: "2026-01-01T00:00:00.000Z", partial: false, warnings: [],
  files: [{ path: "README", size: 5, content: "hello" }, { path: "test.js", size: 30, content: "import value from './index.js';" }, { path: "index.js", size: 15, content: "export default 1;" }],
};
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });
it("renders the fetched public source and never passes credentials", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.mocked(importRepository).mockResolvedValue(repository);
  const html = renderToStaticMarkup(await PublicPreview());
  expect(importRepository).toHaveBeenCalledWith("sindresorhus/escape-string-regexp");
  expect(html).toContain("hello");
  expect(html).toContain("sindresorhus/escape-string-regexp");
  expect(html).toContain("test.js:1");
  expect(html).toContain("index.js");
  expect(html).toContain("Gemini is not configured");
});
it("enables the assistant when configured without exposing the key", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-secret-not-for-client");
  vi.mocked(importRepository).mockResolvedValue(repository);
  const html = renderToStaticMarkup(await PublicPreview());
  expect(html).toContain("sent to Gemini when you submit");
  expect(html).not.toContain("test-secret-not-for-client");
});
it("shows an honest unavailable state for failures and unexpected private results", async () => {
  vi.mocked(importRepository).mockRejectedValueOnce(new Error("network"));
  expect(renderToStaticMarkup(await PublicPreview())).toContain("preview is unavailable");
  vi.mocked(importRepository).mockResolvedValueOnce({ ...repository, isPrivate: true });
  expect(renderToStaticMarkup(await PublicPreview())).toContain("preview is unavailable");
});
