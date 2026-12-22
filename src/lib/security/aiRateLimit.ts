/** Process-local guard; production deployments require a trusted proxy and shared limiter. */
export function createAiRateLimiter(maxKeys = 5000) {
  const entries = new Map<string, number[]>();
  return function limited(key: string, max: number): boolean {
    const now = Date.now();
    const previous = entries.get(key);
    if (!previous && entries.size >= maxKeys) {
      for (const [entry, times] of entries)
        if (times.every((time) => now - time >= 60_000)) entries.delete(entry);
      if (entries.size >= maxKeys) return true;
    }
    const recent = (previous ?? []).filter((time) => now - time < 60_000);
    if (recent.length >= max) return true;
    recent.push(now);
    entries.set(key, recent);
    return false;
  };
}
