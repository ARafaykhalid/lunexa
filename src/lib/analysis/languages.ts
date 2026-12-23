const languages: Record<string, string> = {
  swift: "Swift",
  dart: "Dart",
  vue: "Vue",
  svelte: "Svelte",
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  py: "Python",
  rs: "Rust",
  go: "Go",
  java: "Java",
  kt: "Kotlin",
  c: "C",
  h: "C/C++",
  cpp: "C++",
  cc: "C++",
  cs: "C#",
  rb: "Ruby",
  php: "PHP",
  sh: "Shell",
  css: "CSS",
  html: "HTML",
  md: "Markdown",
  json: "JSON",
  yml: "YAML",
  yaml: "YAML",
};
export function languageForFile(path: string) {
  const extension = path.split(".").pop()?.toLowerCase();
  return extension && Object.hasOwn(languages, extension)
    ? languages[extension]
    : undefined;
}
