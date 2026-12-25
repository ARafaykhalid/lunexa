// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { DiagramCanvas } from "./diagramCanvas";

afterEach(cleanup);

it("lets hover temporarily override keyboard focus and exposes edge direction", () => {
  render(
    <DiagramCanvas
      frame={createRef()}
      scale={0.5}
      geometry={{
        scale: 1,
        bounds: { x0: 0, y0: 0, x1: 300, y1: 100 },
        pockets: [],
        labels: [],
        tiles: ["Client", "API"].map((id, index) => ({
          id,
          title: id,
          x: index * 150,
          y: 0,
          w: 90,
          h: 60,
          file: null,
          href: index ? "/api.ts" : null,
          tone: "toneMint",
          depth: index,
          round: false,
          wrap: false,
        })),
        grooves: [
          {
            id: "request",
            from: "Client",
            to: "API",
            d: "M90 30H150",
            dashed: false,
            tip: { x: 150, y: 30, angle: 0 },
          },
        ],
      }}
    />,
  );
  const client = screen.getByRole("group", { name: "Client" });
  const api = screen.getByRole("link", { name: /Open API/ });
  expect(client.tabIndex).toBe(0);
  expect(client.getAttribute("aria-description")).toContain("To API");
  expect(api.getAttribute("aria-description")).toContain("From Client");
  fireEvent.focus(client);
  fireEvent.pointerEnter(api);
  expect(api.dataset.active).toBe("true");
  fireEvent.pointerLeave(api);
  expect(client.dataset.active).toBe("true");
  fireEvent.blur(client);
  expect(client.dataset.active).toBe("false");
});

it("describes keyboard controls without adding a box below the canvas", () => {
  render(<DiagramCanvas frame={createRef()} scale={1} geometry={null} />);
  const frame = screen.getByRole("group", {
    description: /Use arrow keys to scroll the map/,
  });
  const help = document.getElementById(frame.getAttribute("aria-describedby")!);
  expect(help?.hidden).toBe(true);
});
