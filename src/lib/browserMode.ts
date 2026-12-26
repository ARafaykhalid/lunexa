import "server-only";

/** Server-selected experimental mode; incomplete configuration fails closed. */
export function browserMode(): "legacy" | "browser" | "unavailable" {
  if (process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL !== "1")
    return process.env.NODE_ENV === "production" ? "unavailable" : "legacy";
  return process.env.LUNEXA_SINGLE_INSTANCE === "1" && process.env.LUNEXA_ACCOUNT_EXPERIMENTAL === "1" ? "browser" : "unavailable";
}
