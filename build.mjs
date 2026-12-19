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
  "forms.mjs",
  "audit.mjs",
  "app.mjs",
  "device.mjs",
  "volume.mjs",
  "verbs.mjs",
];
const sizes = [180, 192, 512];
const generated = [...sizes.map(n => "icon-" + n + ".png"), ".nojekyll"];
mkdirSync("dist", { recursive: true });
if (!lstatSync("dist").isDirectory()) throw Error("Unsafe output");
for (const name of readdirSync("dist")) {
  const stat = lstatSync("dist/" + name);
  if ((!assets.includes(name) && !generated.includes(name)) || !stat.isFile() || stat.nlink !== 1)
    throw Error("Unexpected build file");
}
for (const name of assets)
  writeFileSync("dist/" + name, execFileSync("git", ["show", ":" + name]));
// Render the same book and sun on an opaque background for iOS and Android.
// ImageMagick is only required on the build machine.
for (const size of sizes) {
  const scale = size / 64;
  const png = execFileSync("convert", [
    "-size", size + "x" + size, "xc:#285b49", "-draw",
    "scale " + scale + "," + scale +
    " fill '#edc379' circle 32,21 32,12 fill '#f7f5ed'" +
    " path 'M10 25Q21 24 32 34Q43 24 54 25V45Q42 44 32 53Q22 44 10 45Z'" +
    " stroke '#285b49' stroke-width 3 line 32,34 32,53",
    "-strip", "PNG24:-",
  ]);
  writeFileSync("dist/icon-" + size + ".png", png);
}
writeFileSync("dist/.nojekyll", "");
console.log("Built", assets.length + generated.length, "Pages files");
