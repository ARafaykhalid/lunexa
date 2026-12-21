// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { useLayoutStore } from "./layout";

describe("repository layout preferences", () => {
  beforeEach(() => useLayoutStore.setState({ layouts: {} }));
  it("keeps pane sizes separate for each repository", () => {
    useLayoutStore.getState().setLayout("one", [20, 60, 20]);
    useLayoutStore.getState().setLayout("two", [25, 50, 25]);
    expect(useLayoutStore.getState().layouts).toEqual({
      one: [20, 60, 20],
      two: [25, 50, 25],
    });
  });
  it("rejects invalid layouts instead of persisting them", () => {
    useLayoutStore.getState().setLayout("one", [20, 40, 20]);
    useLayoutStore.getState().setLayout("two", [20, NaN, 80]);
    useLayoutStore.getState().setLayout("three", [0, 100, 0]);
    expect(useLayoutStore.getState().layouts).toEqual({});
  });
  it("rejects corrupted persisted pane sizes during hydration", async () => {
    localStorage.setItem(
      "repolens:layouts",
      JSON.stringify({ state: { layouts: { bad: [0, 100, 0] } }, version: 0 }),
    );
    await useLayoutStore.persist.rehydrate();
    expect(useLayoutStore.getState().layouts).toEqual({});
  });
});
