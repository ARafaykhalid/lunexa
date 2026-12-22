import "server-only";
import { join } from "node:path";
import { createFileStorage } from "./fileStorage";

const globalStorage = globalThis as typeof globalThis & {
  repolensStorage?: ReturnType<typeof createFileStorage>;
};
export const storage = (globalStorage.repolensStorage ??= createFileStorage(
  process.env.REPOLENS_DATA_DIR?.trim() || join(process.cwd(), ".data"),
));
