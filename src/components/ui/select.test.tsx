// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Select } from "./select";

// Vitest runs without globals here, so Testing Library's automatic cleanup is off.
afterEach(cleanup);

const options = [
  { value: "ts", label: "TypeScript" },
  { value: "tsx", label: "TSX" },
  { value: "css", label: "CSS" },
];

// An async act: the primitive refocuses the trigger in a microtask.
const key = async (key: string) => {
  await act(async () => {
    fireEvent.keyDown(document.activeElement as Element, { key });
  });
};

const selected = () =>
  screen.getAllByRole("option").filter((option) => option.getAttribute("aria-selected") === "true").map((o) => o.textContent);

function setup() {
  render(<Select aria-label="Language" defaultValue="ts" options={options} />);
  const trigger = screen.getByRole("combobox", { name: "Language" });
  act(() => trigger.focus());
  return trigger;
}

describe("Select", () => {
  it("shows the selected label before the list has ever opened", () => {
    expect(setup().textContent).toBe("TypeScript");
  });

  it("keyboard: Enter opens, arrows move the selection, Enter commits and closes", async () => {
    const trigger = setup();
    await key("Enter");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("option", { name: "TypeScript" }));

    await key("ArrowDown");
    expect(selected()).toEqual(["TSX"]);

    await key("Enter");
    expect(trigger.textContent).toBe("TSX");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("Escape restores the value the list opened with", async () => {
    const trigger = setup();
    await key("Enter");
    await key("ArrowDown");
    await key("ArrowDown");
    expect(trigger.textContent).toBe("CSS");
    await key("Escape");
    expect(trigger.textContent).toBe("TypeScript");
    expect(document.activeElement).toBe(trigger);
  });
});
