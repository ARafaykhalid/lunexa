"use client";

import { useState } from "react";
import { SearchField, Switch } from "@/components/ui";

/** Shows the value a controlled caller sees, so clearing can be checked. */
export function SearchFieldDemo() {
  const [value, setValue] = useState("use client");
  return (
    <span className="inline-flex w-72 flex-col gap-1">
      <SearchField
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Filter files"
        aria-label="Filter files"
      />
      <span className="font-mono text-2xs text-fg-muted">{value || "(empty)"}</span>
    </span>
  );
}

/** Reads the native change event back, so both click and drag can be checked. */
export function SwitchDemo() {
  const [checked, setChecked] = useState(true);
  return (
    <span className="inline-flex items-center gap-3">
      <Switch defaultChecked onCheckedChange={setChecked} aria-label="Drag or click" />
      <span className="font-mono text-2xs text-fg-muted">{checked ? "checked" : "unchecked"}</span>
    </span>
  );
}
