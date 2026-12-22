/** Operator acknowledgment only: this does not verify the actual deployment topology. */
export function browserStorageReady(): boolean {
  return process.env.LUNEXA_BROWSER_STORAGE_EXPERIMENTAL === "1" && process.env.LUNEXA_SINGLE_INSTANCE === "1" && process.env.LUNEXA_ACCOUNT_EXPERIMENTAL === "1";
}
