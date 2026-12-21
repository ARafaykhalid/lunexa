import "server-only";
import { z } from "zod";
import { aiConfig } from "@/config/ai";

/** An unset or blank variable is "not configured", never an error that hides the others. */
const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const envSchema = z.object({
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: optional,
  GITHUB_TOKEN: optional,
  GITHUB_CLIENT_ID: optional,
  GITHUB_CLIENT_SECRET: optional,
  NEXT_PUBLIC_APP_URL: optional,
});

export interface Env {
  geminiKey: string | undefined;
  geminiModel: string;
  githubToken: string | undefined;
  githubOAuth: { clientId: string; clientSecret: string } | undefined;
  appUrl: string;
}

/** Reads configuration on every call so tests and `.env` changes are honoured. Never throws. */
export function getEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  // An unparseable environment (never, with this schema) reads as "nothing configured".
  const env = parsed.success ? parsed.data : envSchema.parse({});
  const or = (value: string | undefined, fallback: string) => value || fallback;
  const clientId = env.GITHUB_CLIENT_ID;
  const clientSecret = env.GITHUB_CLIENT_SECRET;
  return {
    geminiKey: env.GEMINI_API_KEY,
    geminiModel: or(env.GEMINI_MODEL, aiConfig.defaultModel),
    githubToken: env.GITHUB_TOKEN,
    githubOAuth:
      clientId && clientSecret ? { clientId, clientSecret } : undefined,
    appUrl: or(env.NEXT_PUBLIC_APP_URL, "http://localhost:3000"),
  };
}
