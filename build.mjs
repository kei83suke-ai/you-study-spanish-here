// Build solely from the inspected Git index. Never copy a working directory.
import "./guard.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, lstatSync, readdirSync } from "node:fs";
const assets = [
  "index.html",
  "style.css",
  "icon.svg",
  "hills.svg",
  "app.webmanifest",
  "sw.js",
  "core.mjs",
  "audit.mjs",
  "app.mjs",
  "device.mjs",
];
mkdirSync("dist", { recursive: true });
if (!lstatSync("dist").isDirectory()) throw Error("Unsafe output");
for (const name of readdirSync("dist")) {
  const stat = lstatSync("dist/" + name);
  if (!assets.includes(name) || !stat.isFile() || stat.nlink !== 1)
    throw Error("Unexpected build file");
}
for (const name of assets)
  writeFileSync("dist/" + name, execFileSync("git", ["show", ":" + name]));
console.log("Built " + assets.length + " app files");
