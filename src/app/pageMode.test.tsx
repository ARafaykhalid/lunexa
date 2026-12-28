import { afterEach, expect, it, vi } from "vitest";
import { renderToReadableStream } from "react-dom/server";
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/components/layout/workspace", () => ({ Workspace: ({ preview }: { preview?: React.ReactNode }) => <div>Legacy workspace{preview}</div> }));
vi.mock("@/components/layout/browserWorkspace", () => ({ BrowserWorkspace: ({ preview }: { preview?: React.ReactNode }) => <div>Browser workspace{preview}</div> }));
vi.mock("@/components/layout/publicPreview", () => ({ PublicPreview: () => <div>Public preview</div>, PreviewSkeleton: () => <div>Loading preview</div> }));
vi.mock("@/components/layout/repositoryView", () => ({ RepositoryView: () => <div>Legacy repository</div> }));
vi.mock("@/components/layout/browserRepositoryEntry", () => ({ BrowserRepositoryEntry: () => <div>Browser repository</div> }));
import Home from "./page";
import RepositoryPage from "./r/[repoId]/page";
afterEach(() => vi.unstubAllEnvs());
async function markup(element: React.ReactElement) {
  const stream = await renderToReadableStream(element);
  await stream.allReady;
  return new Response(stream).text();
}
it("uses legacy pages by default and selects browser pages only with all flags", async () => {
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  expect(await markup(<Home />)).toContain("Legacy workspace");
  expect(await markup(<Home />)).not.toContain("Public preview");
  expect(await markup(<RepositoryPage params={Promise.resolve({ repoId: "123" })} />)).toContain("Legacy repository");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "1");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "");
  expect(await markup(<Home />)).toContain("workspace is unavailable");
  vi.stubEnv("LUNEXA_SINGLE_INSTANCE", "1");
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  expect(await markup(<Home />)).toContain("Browser workspace");
  expect(await markup(<Home />)).not.toContain("Public preview");
  expect(await markup(<RepositoryPage params={Promise.resolve({ repoId: "123" })} />)).toContain("Browser repository");
});
it("does not render the legacy workspace in unconfigured production", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LUNEXA_BROWSER_STORAGE_EXPERIMENTAL", "");
  const home = await markup(<Home />);
  const repo = await markup(<RepositoryPage params={Promise.resolve({ repoId: "123" })} />);
  expect(home).toContain("workspace is unavailable");
  expect(home).not.toContain("Legacy workspace");
  expect(home).not.toContain("Public preview");
  expect(repo).not.toContain("Legacy repository");
});
