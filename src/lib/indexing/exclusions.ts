const excludedDirectories = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  ".next",
  "coverage",
  "vendor",
  ".turbo",
  ".cache",
  ".ssh",
]);
const binaryExtensions =
  /\.(?:png|jpe?g|gif|webp|avif|ico|svg|svgz|pdf|woff2?|ttf|eot|otf|mp[34]|mov|avi|webm|wav|ogg|zip|gz|tgz|tar|7z|rar|exe|dll|so|dylib|class|jar|wasm|bin|db|sqlite3?|pyc)$/i;
const secretNames =
  /^(?:\.npmrc|\.netrc|credentials.*|secrets.*|id_rsa.*|id_ed25519.*|id_ecdsa.*|id_dsa.*)$/i;
const secretExtensions = /\.(?:pem|key|p12|pfx|keystore|jks)$/i;

/** Returns why a path must never be indexed, or null if its content can be inspected. */
export function exclusionReason(path: string, size: number): string | null {
  const segments = path.split("/");
  if (
    !path ||
    path.length > 4096 ||
    segments.length > 128 ||
    /[\x00-\x1f\x7f]/.test(path) ||
    path.startsWith("/") ||
    path.includes("\\") ||
    segments.some(
      (part) => !part || part.length > 255 || part === "." || part === "..",
    )
  )
    return "unsafe path";
  if (segments.some((part) => excludedDirectories.has(part.toLowerCase())))
    return "excluded directory";
  const name = segments.at(-1)!;
  if (
    (/^\.env/i.test(name) && name.toLowerCase() !== ".env.example") ||
    secretNames.test(name) ||
    secretExtensions.test(name)
  )
    return "sensitive file";
  if (binaryExtensions.test(name)) return "binary file";
  if (
    /\.(?:min|generated|gen)\.[^.]+$/i.test(name) ||
    /\.(?:map|tsbuildinfo)$/i.test(name)
  )
    return "generated file";
  if (!Number.isSafeInteger(size) || size < 0 || size > 512 * 1024)
    return "file too large";
  return null;
}

export function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Keep example variable names and line numbers, never comments or example values. */
export function sanitizeEnvironmentExample(
  path: string,
  content: string,
): string {
  if (!/(?:^|\/)\.env\.example$/i.test(path)) return content;
  let quote: string | undefined;
  function closingQuote(line: string, delimiter: string): boolean {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\") { i++; continue; }
      if (line[i] === delimiter) return true;
    }
    return false;
  }
  return content
    .split(/\r?\n/)
    .map((line) => {
      if (quote) {
        if (closingQuote(line, quote)) quote = undefined;
        return "";
      }
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*/.exec(line);
      if (!match) return "";
      const value = line.slice(match[0].length);
      const start = value[0];
      if ((start === "'" || start === '"' || start === "`") && !closingQuote(value.slice(1), start)) quote = start;
      return `${match[1]}=`;
    })
    .join("\n");
}
