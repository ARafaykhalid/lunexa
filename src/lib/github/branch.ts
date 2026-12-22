import { z } from "zod";
/** Git ref restrictions; an entire branch name is always encoded as one URL segment. */
export const branchSchema = z
  .string()
  .min(1)
  .max(255)
  .refine(
    (name) =>
      !/[\x00-\x20\x7f~^:?*\[\\]/.test(name) &&
      !name.includes("..") &&
      !name.includes("@{") &&
      !name.startsWith("/") &&
      !name.endsWith("/") &&
      !name.endsWith(".") &&
      name
        .split("/")
        .every(
          (part) =>
            part.length > 0 && !part.startsWith(".") && !part.endsWith(".lock"),
        ),
    "Invalid branch name",
  );
