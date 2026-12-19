/**
 * scripts/set_origins.mjs
 * One-command switcher updating peer URLs across hub HOCON, manifest, and data.js
 * when moving from localhost testing to live production HTTPS origins.
 *
 * Usage:
 *   node scripts/set_origins.mjs \
 *     --arbiter https://fairrelay-arbiter.netlify.app \
 *     --clinic  https://fairrelay-clinic.netlify.app \
 *     --coop    https://fairrelay-coop.netlify.app
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const getArg = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1]?.replace(/\/+$/, "") : null;
};

const arbiter = getArg("--arbiter") || "http://127.0.0.1:8091";
const clinic = getArg("--clinic") || "http://localhost:8092";
const coop = getArg("--coop") || "http://[::1]:8093";

const originPairs = [
  [/https?:\/\/(?:127\.0\.0\.1:8091|fairrelay-arbiter\.netlify\.app)/g, arbiter],
  [/https?:\/\/(?:localhost:8092|fairrelay-clinic\.netlify\.app)/g, clinic],
  [/https?:\/\/(?:\[::1\]:8093|fairrelay-coop\.netlify\.app)/g, coop],
];

function replaceInFile(filePath, pairs) {
  let content = fs.readFileSync(filePath, "utf8");
  for (const [pattern, to] of pairs) {
    content = content.replace(pattern, to);
  }
  fs.writeFileSync(filePath, content, "utf8");
}

for (const rel of [
  "sites/hub/fairrelay_hub.hocon",
  "sites/hub/agent-manifest.json",
  "sites/hub/data.js",
]) {
  replaceInFile(path.join(ROOT, rel), originPairs);
}

console.log(`Updated peer origins:\n  arbiter: ${arbiter}\n  clinic : ${clinic}\n  coop   : ${coop}`);
console.log("Now run: node scripts/build_all.mjs");
