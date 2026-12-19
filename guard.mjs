// Check Git index blobs, including force-added files. No private input required.
import { execFileSync } from "node:child_process";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const allowed = new Set([
  ".gitignore",
  "audit.mjs",
  "audit.test.mjs",
  "guard.mjs",
  "index.html",
  "style.css",
  "icon.svg",
  "hills.svg",
  "app.webmanifest",
  "sw.js",
  "core.mjs",
  "forms.mjs",
  "app.mjs",
  "device.mjs",
  "volume.mjs",
  "verbs.mjs",
  "verify.mjs",
  "regression.test.mjs", "RULES.md",
  "browser_test.py",
  "build.mjs",
]);
const sensitive = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|AIza|AKIA)[\w-]{12,}/,
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
  /docs\.google\.com|Bearer\s+\S+/i,
  /(?:password|api[_-]?key|secret|token)\s*[:=]/i,
  /[\w+-]{48,}/,
  /\x00/,
  /["'](?:A[12]|B[12]|C[12])["']\s*\]\s*,\s*\[/,
];
for (const entry of git("ls-files", "--stage", "-z")
  .split("\0")
  .filter(Boolean)) {
  const [meta, path, ...extra] = entry.split("\t");
  const [mode, hash, stage] = meta.split(" ");
  if (
    extra.length ||
    mode !== "100644" ||
    stage !== "0" ||
    !allowed.delete(path)
  )
    throw Error("Unexpected source tree");
  const code = git("cat-file", "blob", hash);
  if (
    code.length > (path === "app.mjs" ? 45000 : 16000) ||
    sensitive.some((pattern) => pattern.test(code))
  )
    throw Error("Review staged source: " + path);
}
if (allowed.size) throw Error("Missing source");
console.log("Source index checked");
