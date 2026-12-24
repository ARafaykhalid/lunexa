export const aiConfig = {
  defaultModel: "gemini-3.5-flash-lite",
  /** Characters of retrieved repository context sent with a request; ≈ 4 characters per token. */
  contextCharBudget: 60_000,
} as const;
