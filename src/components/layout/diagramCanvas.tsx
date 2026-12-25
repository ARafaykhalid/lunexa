"use client";

import { ReferenceDialog } from "./referenceDialog";

import { useId, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, Box, Minus, Plus, Scan } from "lucide-react";
import { Button, IconButton } from "@/components/ui";
import type { CarvedGeometry, Rect } from "./gitdiagram/carvedGeometry";
import styles from "./diagramCanvas.module.css";

const diagramViewport =
  "max-h-[70vh] overflow-auto map-frame rounded-2xl bg-surface cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent-text p-3 sm:p-4";

export function DiagramZoom({
  onOut,
  onFit,
  onIn,
}: {
  onOut: () => void;
  onFit: () => void;
  onIn: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Diagram zoom"
      className="inline-flex items-center gap-0.5 rounded-full bg-surface-raised p-1 [&_button]:rounded-full"
    >
      <IconButton variant="ghost" size="sm" label="Zoom out" onClick={onOut}>
        <Minus className="size-3.5" />
      </IconButton>
      <Button
        variant="ghost"
        size="sm"
        onClick={onFit}
        aria-label="Fit diagram"
      >
        <Scan className="size-3.5" />
        Fit
      </Button>
      <IconButton variant="ghost" size="sm" label="Zoom in" onClick={onIn}>
        <Plus className="size-3.5" />
      </IconButton>
    </div>
  );
}

function position(box: Rect) {
  return { left: box.x, top: box.y, width: box.w, height: box.h };
}

export function diagramSize({ bounds }: CarvedGeometry) {
  const left = Math.min(0, bounds.x0) - 16;
  const top = Math.min(0, bounds.y0) - 16;
  return {
    left,
    top,
    width: bounds.x1 - left + 16,
    height: bounds.y1 - top + 16,
  };
}

export function DiagramCanvas({
  geometry,
  scale,
  frame,
  label = "Architecture diagram",
  layout,
  onSelect,
}: {
  geometry: CarvedGeometry | null;
  scale: number;
  frame: React.RefObject<HTMLDivElement | null>;
  label?: string;
  layout?: string;
  onSelect?: (id: string) => void;
}) {
  const pattern = `diagram-dots-${useId().replace(/[^\w-]/g, "")}`;
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const help = useId();
  const active = hovered ?? focused;
  const current = geometry?.tiles.find((tile) => tile.id === active);
  const connections =
    geometry?.grooves.filter(
      (edge) => edge.from === active || edge.to === active,
    ) ?? [];
  return (
    <>
      <div
        ref={frame}
        role="group"
        aria-label={label}
        aria-describedby={help}
        tabIndex={0}
        data-layout={layout}
        className={diagramViewport}
        onPointerDown={(event) => {
          if (
            event.pointerType !== "mouse" ||
            event.button !== 0 ||
            (event.target as Element).closest("[data-depth]")
          )
            return;
          const box = event.currentTarget;
          if (
            box.scrollWidth <= box.clientWidth &&
            box.scrollHeight <= box.clientHeight
          )
            return;
          box.setPointerCapture(event.pointerId);
          drag.current = {
            x: event.clientX + box.scrollLeft,
            y: event.clientY + box.scrollTop,
          };
        }}
        onPointerMove={(event) => {
          if (
            !drag.current ||
            !event.currentTarget.hasPointerCapture(event.pointerId)
          )
            return;
          event.currentTarget.scrollTo(
            drag.current.x - event.clientX,
            drag.current.y - event.clientY,
          );
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {geometry ? (
          <div style={{ zoom: scale, width: "fit-content", margin: "auto" }}>
            <Drawing
              {...{
                geometry,
                active,
                onSelect,
                pattern,
                setHovered,
                setFocused,
              }}
            />
          </div>
        ) : (
          <p className="grid min-h-40 place-items-center">
            Drawing architecture…
          </p>
        )}
      </div>
      <span id={help} hidden>
        Tab through components. Use arrow keys to scroll the map.
      </span>
      <div
        className="mt-2 min-h-6 break-words text-xs leading-5 text-fg-secondary"
        aria-hidden="true"
      >
        {current ? (
          <>
            <strong className="text-fg">{current.title}</strong>
            {current.file && (
              <span className="font-mono"> · {current.file}</span>
            )}
            {" · "}
            {connections.length}{" "}
            {connections.length === 1 ? "connection" : "connections"}
          </>
        ) : (
          <>
            <span className="hidden sm:inline">Tab or hover to inspect · </span>
            Drag to pan
          </>
        )}
      </div>
      {geometry && !onSelect && (
        <ReferenceDialog title="Component list">
          <ul className="max-h-64 divide-y divide-border-subtle overflow-auto">
            {geometry.tiles.map((tile) => {
              const content = (
                <>
                  {tile.title}
                  {tile.file && (
                    <span className="font-mono text-xs text-fg-secondary">
                      {" "}
                      · {tile.file}
                    </span>
                  )}
                </>
              );
              return (
                <li key={tile.id} className="break-words">
                  {tile.href ? (
                    <a
                      href={tile.href}
                      target="_blank"
                      rel="noreferrer"
                      className="block px-2 py-3 text-accent-text hover:underline focus-visible:-outline-offset-2"
                    >
                      {content}
                      <span className="sr-only"> (new tab)</span>
                    </a>
                  ) : (
                    <span className="block px-2 py-3">{content}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </ReferenceDialog>
      )}
    </>
  );
}

function Drawing({
  geometry,
  active,
  onSelect,
  pattern,
  setHovered,
  setFocused,
}: {
  geometry: CarvedGeometry;
  active: string | null;
  onSelect?: (id: string) => void;
  pattern: string;
  setHovered: (id: string | null) => void;
  setFocused: (id: string | null) => void;
}) {
  const names = new Map(geometry.tiles.map((tile) => [tile.id, tile.title]));
  const { left, top, width, height } = diagramSize(geometry);
  const incident = new Set(
    geometry.grooves
      .filter((edge) => edge.from === active || edge.to === active)
      .map((edge) => edge.id),
  );

  return (
    <div
      className={styles.plane}
      style={
        { width, height, "--diagram-text": geometry.text ?? 1 } as CSSProperties
      }
    >
      <svg
        className={styles.grid}
        width={width}
        height={height}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={pattern}
            width="22"
            height="22"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${pattern})`} />
      </svg>
      <div className={styles.graph} style={{ left: -left, top: -top }}>
        {geometry.pockets.map((group) => (
          <div
            className={styles.group}
            key={group.id}
            style={position(group)}
            data-pocket={group.id}
          >
            <span
              className={styles.groupName}
              style={{ left: group.labelBox.x - group.x + 6 }}
            >
              {group.label}
            </span>
          </div>
        ))}

        <svg
          className={styles.routes}
          width={width}
          height={height}
          viewBox={`${left} ${top} ${width} ${height}`}
          style={{ left, top }}
          aria-hidden="true"
        >
          {geometry.grooves.map((edge) => (
            <g
              key={edge.id}
              className={styles.edge}
              data-active={incident.has(edge.id)}
              data-muted={Boolean(active) && !incident.has(edge.id)}
            >
              <path
                d={edge.d}
                fill="none"
                strokeDasharray={edge.dashed ? "5 4" : undefined}
              />
              <path
                d="M-6,-3 L0,0 L-6,3"
                fill="none"
                transform={`translate(${edge.tip.x} ${edge.tip.y}) rotate(${edge.tip.angle})`}
              />
            </g>
          ))}
        </svg>

        {geometry.labels.map((label) => (
          <span
            key={label.id}
            className={styles.edgeLabel}
            style={position(label)}
            data-active={incident.has(label.id)}
          >
            {label.text}
          </span>
        ))}

        {geometry.tiles.map((tile) => {
          const isInteractive = Boolean(onSelect || tile.href);
          const contents = (
            <>
              {tile.round && (
                <span className={styles.icon} aria-hidden="true">
                  <Box />
                </span>
              )}
              <span className={styles.nodeText}>
                <span className={styles.title}>{tile.title}</span>
                {tile.file && <span className={styles.file}>{tile.file}</span>}
              </span>
              {isInteractive && (
                <ArrowUpRight className={styles.action} aria-hidden="true" />
              )}
            </>
          );
          const properties = {
            className: styles.node,
            style: position(tile),
            "data-depth": tile.depth,
            "data-endpoint": tile.round || undefined,
            "data-active": active === tile.id,
            "aria-description": [
              tile.file,
              ...geometry.grooves.flatMap((edge) =>
                edge.from === tile.id
                  ? ["To " + names.get(edge.to)]
                  : edge.to === tile.id
                    ? ["From " + names.get(edge.from)]
                    : [],
              ),
              tile.href && !onSelect ? "Opens in a new tab" : null,
            ]
              .filter(Boolean)
              .join(". "),
            onPointerEnter: (event: React.PointerEvent) => {
              if (event.pointerType !== "touch") setHovered(tile.id);
            },
            onPointerLeave: () => setHovered(null),
            onFocus: () => {
              setHovered(null);
              setFocused(tile.id);
            },
            onBlur: () => setFocused(null),
          };
          if (onSelect) {
            return (
              <button
                key={tile.id}
                {...properties}
                type="button"
                aria-label={`Inspect ${tile.title}`}
                onClick={() => onSelect(tile.id)}
              >
                {contents}
              </button>
            );
          }
          if (tile.href) {
            return (
              <a
                key={tile.id}
                {...properties}
                href={tile.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${tile.file ?? tile.title} · ${tile.title}`}
              >
                {contents}
              </a>
            );
          }
          return (
            <div
              key={tile.id}
              role="group"
              aria-label={tile.title}
              tabIndex={0}
              {...properties}
            >
              {contents}
            </div>
          );
        })}
      </div>
    </div>
  );
}
