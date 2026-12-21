"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CornerDownLeft, Search } from "lucide-react";
import {
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
} from "@toloxia-beta/react-primitives";
import { Combobox, ComboboxOption } from "./combobox";
import { filterCommands, type CommandGroup, type CommandLike } from "./commandFilter";
import { Dialog } from "./dialog";
import { Kbd } from "./kbd";

export interface PaletteCommand extends CommandLike {
  icon?: ReactNode;
  /** Keys separated by spaces, each drawn as a key cap. */
  shortcut?: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandGroup<PaletteCommand>[];
  /** Runs the chosen command. It should close the palette. */
  onSelect: (command: PaletteCommand) => void;
  placeholder?: string;
}

/* The list is part of the dialog's surface, not a floating popup, so it flows under the input. */
const inlineList: CSSProperties = { position: "relative", top: "auto", left: "auto" };

/**
 * The `Ctrl+K` palette: a search field over grouped commands, ranked by
 * `filterCommands`. Arrow keys move, Enter runs, Escape closes.
 */
export function CommandPalette({
  open,
  onOpenChange,
  groups,
  onSelect,
  placeholder = "Type a command or search…",
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  // The primitive rewrites the input when it commits or reverts on Escape. The
  // palette is closing by then, and the list should fade out as it was.
  const closing = useRef(false);
  const results = filterCommands(groups, query);

  // Opens empty. Reset during the render that opens it, so no frame shows the last query.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setQuery("");
  }

  useEffect(() => {
    if (open) closing.current = false;
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      aria-label="Command palette"
      closeButton={false}
      className="top-[18vh] w-[min(92vw,36rem)] translate-y-0 gap-0 overflow-hidden p-0"
    >
      <Combobox
        open
        inputValue={query}
        onInputValueChange={(text) => {
          if (!closing.current) setQuery(text);
        }}
        onValueChange={(id) => {
          closing.current = true;
          const command = groups.flatMap((group) => group.commands).find((item) => item.id === id);
          if (command) onSelect(command);
        }}
        onOpenChange={(next, details) => {
          // A pointer outside closes the dialog itself; Tab moves on inside it.
          if (!next && details?.reason === "escape-key-down") {
            closing.current = true;
            onOpenChange(false);
          }
        }}
      >
        <div className="flex h-12 items-center gap-2.5 border-b border-border-subtle px-3">
          <Search aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
          <ComboboxInputPrimitive
            aria-label="Search commands"
            placeholder={placeholder}
            className="h-full w-full bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted"
          />
        </div>
        <ComboboxContentPrimitive className="max-h-[min(50vh,24rem)] overflow-y-auto p-2" style={inlineList}>
          {results.length === 0 ? (
            <p className="px-2 py-8 text-center text-dense text-fg-muted">No results.</p>
          ) : (
            results.map((group) => (
              <div key={group.id} role={group.label ? "group" : undefined} aria-label={group.label}>
                {group.label ? (
                  <div className="px-2 pt-2 pb-1 text-2xs font-medium text-fg-muted select-none">{group.label}</div>
                ) : null}
                {group.commands.map((command) => (
                  <ComboboxOption key={command.id} value={command.id} className="h-9 gap-2.5">
                    {command.icon ? (
                      <span className="flex size-4 shrink-0 items-center justify-center text-fg-muted [&_svg]:size-4">
                        {command.icon}
                      </span>
                    ) : null}
                    <span className="flex-1 truncate">{command.label}</span>
                    {command.shortcut ? (
                      <span className="flex shrink-0 items-center gap-1">
                        {command.shortcut.split(" ").map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </span>
                    ) : null}
                  </ComboboxOption>
                ))}
              </div>
            ))
          )}
        </ComboboxContentPrimitive>
        <div className="flex items-center gap-4 border-t border-border-subtle px-3 py-2 text-2xs text-fg-muted">
          <Hint keys={[<ArrowUp key="up" className="size-3" />, <ArrowDown key="down" className="size-3" />]}>
            Navigate
          </Hint>
          <Hint keys={[<CornerDownLeft key="enter" className="size-3" />]}>Open</Hint>
          <Hint keys={["Esc"]}>Close</Hint>
        </div>
      </Combobox>
    </Dialog>
  );
}

function Hint({ keys, children }: { keys: ReactNode[]; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center gap-1">
        {keys.map((key, index) => (
          <Kbd key={index}>{key}</Kbd>
        ))}
      </span>
      {children}
    </span>
  );
}
