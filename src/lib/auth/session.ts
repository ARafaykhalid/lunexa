import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { mongoDatabase } from "@/lib/mongo/client";

export const userSchema = z.object({
  id: z.string().regex(/^\d{1,20}$/),
  login: z.string().min(1).max(39),
});
export type User = z.infer<typeof userSchema>;
export const sessionCookie = "lunexa-session";
const lifetime = 30 * 24 * 60 * 60 * 1000;
function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export async function createSession(user: User): Promise<string> {
  const validated = userSchema.parse(user);
  const token = randomBytes(32).toString("base64url");
  const db = await mongoDatabase();
  const sessions = db.collection("sessions");
  await sessions.createIndexes([
    { key: { hash: 1 }, unique: true },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ]);
  await sessions.insertOne({
    hash: digest(token),
    user: validated,
    expiresAt: new Date(Date.now() + lifetime),
  });
  return token;
}
export async function getSession(
  token: string | undefined,
): Promise<User | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const db = await mongoDatabase();
  const value = await db
    .collection("sessions")
    .findOne({ hash: digest(token), expiresAt: { $gt: new Date() } });
  if (!value) return null;
  const parsed = userSchema.safeParse(value.user);
  return parsed.success ? parsed.data : null;
}
export async function deleteSession(token: string | undefined): Promise<void> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const db = await mongoDatabase();
  await db.collection("sessions").deleteOne({ hash: digest(token) });
}
