// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
vi.mock("./generatedDiagram", () => ({ GeneratedDiagram: () => null }));
import { Architecture } from "./architecture";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
async function openEvidence(category: string) {
  fireEvent.click(await screen.findByText(/^Source evidence/));
  fireEvent.click(screen.getByText(new RegExp(`^${category} ·`)));
}
it("retries a failed graph request with the same workspace owner", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(Response.json({ graph: { nodes: [], edges: [], cycles: [] } }));
  vi.stubGlobal("fetch", fetcher);
  render(<Architecture repoId="123" browserOwner="42" isPrivate={false} onOpen={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Could not load");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No supported source files found.")).toBeTruthy();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ headers: { "X-Lunexa-Owner": "42" } }));
});
it("opens the call site and route source from the API relationship list", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ graph: { nodes: ["src/client.ts", "src/app/api/items/route.ts"], edges: [], cycles: [], apiCalls: [{ from: "src/client.ts", to: "src/app/api/items/route.ts", line: 4, path: "/api/items" }] } })));
  const onOpen = vi.fn();
  render(<Architecture repoId="123" isPrivate={false} onOpen={onOpen} />);
  await openEvidence("Potential API calls");
  fireEvent.click(await screen.findByRole("button", { name: "src/client.ts:4" }));
  fireEvent.click(screen.getByRole("button", { name: "src/app/api/items/route.ts" }));
  expect(onOpen).toHaveBeenNthCalledWith(1, "src/client.ts", 4);
  expect(onOpen).toHaveBeenNthCalledWith(2, "src/app/api/items/route.ts", 1);
});
it("opens the import and the manifest declaration for external packages", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ graph: { nodes: ["src/client.ts"], edges: [], cycles: [], externalPackages: [{ from: "src/client.ts", line: 3, package: "react", specifier: "react/jsx-runtime", manifest: "package.json", manifestLine: 5 }] } })));
  const onOpen = vi.fn();
  render(<Architecture repoId="123" isPrivate={false} onOpen={onOpen} />);
  await openEvidence("Declared package references");
  fireEvent.click(await screen.findByRole("button", { name: "src/client.ts:3" }));
  fireEvent.click(screen.getByRole("button", { name: "package.json:5" }));
  expect(onOpen).toHaveBeenNthCalledWith(1, "src/client.ts", 3);
  expect(onOpen).toHaveBeenNthCalledWith(2, "package.json", 5);
});
it("opens the JSX usage, component source, and import evidence", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ graph: { nodes: ["src/app.tsx", "src/card.tsx"], edges: [], cycles: [], components: [{ from: "src/app.tsx", to: "src/card.tsx", line: 8, importLine: 2, component: "Card" }] } })));
  const onOpen = vi.fn();
  render(<Architecture repoId="123" isPrivate={false} onOpen={onOpen} />);
  await openEvidence("Potential component usage");
  fireEvent.click(await screen.findByRole("button", { name: "src/app.tsx:8" }));
  fireEvent.click(screen.getByRole("button", { name: "src/card.tsx" }));
  fireEvent.click(screen.getByRole("button", { name: "import:2" }));
  expect(onOpen).toHaveBeenNthCalledWith(1, "src/app.tsx", 8);
  expect(onOpen).toHaveBeenNthCalledWith(2, "src/card.tsx", 1);
  expect(onOpen).toHaveBeenNthCalledWith(3, "src/app.tsx", 2);
});
it("opens Prisma access, schema declaration, and client construction", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ graph: { nodes: ["src/db.ts"], edges: [], cycles: [], database: [{ from: "src/db.ts", line: 3, client: "db", constructorLine: 2, model: "User", schema: "prisma/schema.prisma", modelLine: 1, operation: "findMany" }] } })));
  const onOpen = vi.fn();
  render(<Architecture repoId="123" isPrivate={false} onOpen={onOpen} />);
  await openEvidence("Potential Prisma model access");
  fireEvent.click(await screen.findByRole("button", { name: "src/db.ts:3" }));
  fireEvent.click(screen.getByRole("button", { name: "prisma/schema.prisma:1" }));
  fireEvent.click(screen.getByRole("button", { name: "client:2" }));
  expect(onOpen).toHaveBeenNthCalledWith(1, "src/db.ts", 3);
  expect(onOpen).toHaveBeenNthCalledWith(2, "prisma/schema.prisma", 1);
  expect(onOpen).toHaveBeenNthCalledWith(3, "src/db.ts", 2);
});
it("connects module selection, details and source navigation", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ graph: { nodes: ["src/client.ts", "lib/shared.ts"], edges: [{ from: "src/client.ts", to: "lib/shared.ts", line: 3 }], cycles: [] } })));
  const onOpen = vi.fn();
  render(<Architecture repoId="123" isPrivate={false} onOpen={onOpen} />);
  expect(await screen.findByRole("region", { name: "Graph summary" })).toBeTruthy();
  expect(screen.getByText("Source evidence · 1 total")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show files" })).toBeTruthy();
  fireEvent.click(screen.getByText("Module index"));
  const moduleButton = screen.getByRole("button", { name: "Select src" });
  moduleButton.focus();
  expect(document.activeElement).toBe(moduleButton);
  fireEvent.click(moduleButton);
  expect(moduleButton.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("region", { name: "Selected module details" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Connections" })).toBeTruthy();
  fireEvent.click(within(screen.getByRole("region",{name:"Selected module details"})).getByRole("button", { name: "src/client.ts:3" }));
  expect(onOpen).toHaveBeenCalledWith("src/client.ts", 3);
});
