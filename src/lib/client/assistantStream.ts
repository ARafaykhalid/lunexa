import { z } from "zod";
import { savedAnswerSchema } from "@/schemas/ai/conversation";
import { answerSchema, type Answer } from "@/schemas/ai/answer";
const answerEvent = z.object({ answer: savedAnswerSchema });
const progressEvent = z.object({ received: z.number().int().nonnegative() });
const claimEvent = z.object({ claim: answerSchema.shape.claims.element });
const errorEvent = z.object({
  error: z.object({ message: z.string().max(1000) }),
});

/** Decode SSE incrementally; only complete, validated answers are returned to the UI. */
export async function readAssistantStream(
  response: Response,
  onProgress: (received: number) => void,
  onClaim?: (claim: Answer["claims"][number]) => void,
  onReset?: () => void,
) {
  if (!response.ok) {
    const parsed = errorEvent.safeParse(await response.json());
    throw new Error(
      parsed.success
        ? parsed.data.error.message
        : "The assistant could not answer.",
    );
  }
  if (
    !response.body ||
    !response.headers.get("content-type")?.includes("text/event-stream")
  )
    throw new Error("The assistant returned an invalid stream.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer: z.infer<typeof savedAnswerSchema> | undefined;
  let claimCount = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      if (buffer.length > 200_000)
        throw new Error("The assistant response was too large.");
      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = /^event: (.+)$/m.exec(frame)?.[1];
        const data = /^data: (.+)$/m.exec(frame)?.[1];
        if (!event || !data) continue;
        let value: unknown;
        try {
          value = JSON.parse(data);
        } catch {
          throw new Error("The assistant returned an invalid stream.");
        }
        if (event === "progress") {
          const parsed = progressEvent.safeParse(value);
          if (parsed.success) onProgress(parsed.data.received);
        } else if (event === "reset" && !answer) {
          claimCount = 0;
          onReset?.();
        } else if (event === "claim" && !answer) {
          const parsed = claimEvent.safeParse(value);
          if (!parsed.success || ++claimCount > 12) throw new Error("The assistant returned an invalid stream.");
          onClaim?.(parsed.data.claim);
        } else if (event === "answer") {
          const parsed = answerEvent.safeParse(value);
          if (!parsed.success)
            throw new Error("The assistant returned an invalid answer.");
          answer = parsed.data.answer;
        } else if (event === "error") {
          const parsed = errorEvent.safeParse(value);
          throw new Error(
            parsed.success
              ? parsed.data.error.message
              : "The assistant could not answer.",
          );
        }
      }
      if (chunk.done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (!answer) throw new Error("The assistant response ended unexpectedly.");
  return answer;
}
