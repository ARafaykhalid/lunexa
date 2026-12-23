import { expect, it, vi } from "vitest";
import { checkDependencies } from "./dependencies";
it("compares the latest release with declared ranges without claiming installed versions", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async () =>
        new Response(JSON.stringify({ version: "2.1.0" }), { status: 200 }),
    );
  const files = [
    {
      path: "package.json",
      content: JSON.stringify({
        dependencies: { alpha: "^1.0.0", beta: "^2.0.0", local: "workspace:*" },
      }),
    },
  ];
  const report = await checkDependencies(files, { fetcher });
  expect(report.dependencies).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "alpha",
        status: "outside-range",
        latest: "2.1.0",
      }),
      expect.objectContaining({ name: "beta", status: "within-range" }),
      expect.objectContaining({ name: "local", status: "unsupported" }),
    ]),
  );
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0]?.[0]).toBe(
    "https://registry.npmjs.org/alpha/latest",
  );
  expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
});
it("does not reuse or populate the shared package cache when disabled", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ version: "1.2.3" }), { status: 200 }));
  vi.stubGlobal("fetch", fetcher);
  try {
    const files = [{ path: "package.json", content: JSON.stringify({ dependencies: { "isolated-example": "^1.0.0" } }) }];
    await checkDependencies(files, { cache: false });
    await checkDependencies(files, { cache: false });
    expect(fetcher).toHaveBeenCalledTimes(2);
    await checkDependencies(files);
    expect(fetcher).toHaveBeenCalledTimes(3);
  } finally { vi.unstubAllGlobals(); }
});
