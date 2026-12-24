import { connection } from "next/server";
import { getEnv } from "@/lib/env";
export async function GET() {
  await connection();
  return Response.json(
    { configured: Boolean(getEnv().geminiKey) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
