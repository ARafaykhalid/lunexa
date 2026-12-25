"use client";

import { useEffect, useState } from "react";
import type { Measure } from "./carvedGeometry";
import { createTextMeasure } from "./textMeasure";
import styles from "../diagramCanvas.module.css";

let shared: Promise<Measure> | undefined;

export function useDiagramMeasure() {
  const [measure, setMeasure] = useState<Measure | null>(null);

  useEffect(() => {
    let active = true;
    shared ??= createTextMeasure({
      measure: styles.measure,
      title: styles.title,
      file: styles.file,
      label: styles.edgeLabel,
      groupName: styles.groupName,
    });
    void shared.then((value) => {
      if (active) setMeasure(() => value);
    });
    return () => {
      active = false;
    };
  }, []);

  return measure;
}
