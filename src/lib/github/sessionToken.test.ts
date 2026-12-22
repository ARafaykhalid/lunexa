import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
import { connectSessionGitHub, disconnectSessionGitHub, sessionGitHubToken, sessionGitHubCredential } from "./sessionToken";

const alice = "a".repeat(43), bob = "b".repeat(43);
beforeEach(() => {
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "1");
  mocks.session.mockReset().mockImplementation(async (session: string) => session === alice ? { id: "42", login: "alice" } : { id: "43", login: "bob" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ id: 42 })));
});
afterEach(() => { disconnectSessionGitHub(alice); disconnectSessionGitHub(bob); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("isolates credentials by session and never falls back to a global token", async () => {
  await connectSessionGitHub(alice, "synthetic-credential-a");
  expect(await sessionGitHubToken(alice)).toBe("synthetic-credential-a");
  expect(await sessionGitHubToken(bob)).toBeUndefined();
  disconnectSessionGitHub(alice);
  expect(await sessionGitHubToken(alice)).toBeUndefined();
});
it("rejects credentials belonging to another GitHub account", async () => {
  await expect(connectSessionGitHub(bob, "synthetic-credential-b")).rejects.toThrow("GITHUB_ACCOUNT_MISMATCH");
  expect(await sessionGitHubToken(bob)).toBeUndefined();
});
it("refuses a revoked session and does not retain a pending sign-out connection", async () => {
  let resolve: ((value: Response) => void) | undefined;
  vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise<Response>((done) => { resolve = done; })));
  const pending = connectSessionGitHub(alice, "synthetic-credential-a");
  await vi.waitFor(() => expect(resolve).toBeTypeOf("function"));
  disconnectSessionGitHub(alice);
  resolve?.(Response.json({ id: 42 }));
  await expect(pending).rejects.toThrow("SESSION_REQUIRED");
  expect(await sessionGitHubToken(alice)).toBeUndefined();
});
it("checks session validity on every retrieval", async () => {
  await connectSessionGitHub(alice, "synthetic-credential-a");
  mocks.session.mockResolvedValue(null);
  expect(await sessionGitHubToken(alice)).toBeUndefined();
});
it("aborts operations using a credential when its session disconnects", async () => {
  await connectSessionGitHub(alice, "synthetic-credential-a");
  const credential = await sessionGitHubCredential(alice);
  expect(credential?.signal.aborted).toBe(false);
  disconnectSessionGitHub(alice);
  expect(credential?.signal.aborted).toBe(true);
});
it("keeps the path disabled by default", async () => {
  vi.stubEnv("LUNEXA_ACCOUNT_EXPERIMENTAL", "");
  await expect(connectSessionGitHub(alice, "synthetic-credential-a")).rejects.toThrow("ACCOUNT_NOT_READY");
});
