export interface CommandLike {
  id: string;
  label: string;
  /** Extra words a search should find this command by. */
  keywords?: readonly string[];
}

export interface CommandGroup<T extends CommandLike = CommandLike> {
  id: string;
  label?: string;
  commands: T[];
}

const SUBSEQUENCE = 20;
const SUBSTRING = 60;
const WORD_START = 80;
const PREFIX = 100;
const KEYWORD_PENALTY = 20;

/** A small penalty so "tabs" outranks "table of contents" for "ta"; capped so long labels still score. */
function lengthPenalty(text: string, query: string): number {
  return Math.min(text.length - query.length, 50) * 0.1;
}

function isSubsequence(text: string, query: string): boolean {
  let position = -1;
  for (const char of query) {
    position = text.indexOf(char, position + 1);
    if (position === -1) return false;
  }
  return true;
}

function scoreText(text: string, query: string): number {
  const index = text.indexOf(query);
  if (index === 0) return PREFIX - lengthPenalty(text, query);
  if (index === -1) return isSubsequence(text, query) ? SUBSEQUENCE : 0;
  // A word further in ranks below one nearer the start.
  if (/\s/.test(text[index - 1]!)) return WORD_START - index * 0.1;
  return SUBSTRING;
}

/** Higher is a better match; 0 means no match. An empty query matches everything equally. */
export function scoreCommand(command: CommandLike, query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 1;
  const byLabel = scoreText(command.label.toLowerCase(), needle);
  const byKeyword = Math.max(
    0,
    ...(command.keywords ?? []).map(
      (keyword) => scoreText(keyword.toLowerCase(), needle) - KEYWORD_PENALTY,
    ),
  );
  return Math.max(byLabel, byKeyword);
}

/** The groups that still have a matching command, each best first. */
export function filterCommands<T extends CommandLike>(
  groups: readonly CommandGroup<T>[],
  query: string,
): CommandGroup<T>[] {
  const result: CommandGroup<T>[] = [];
  for (const group of groups) {
    const scored = group.commands.map((command) => ({ command, score: scoreCommand(command, query) }));
    const commands = scored
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.command);
    if (commands.length > 0) result.push({ ...group, commands });
  }
  return result;
}
