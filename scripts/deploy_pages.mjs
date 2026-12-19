/**
 * scripts/deploy_pages.mjs
 * Deploys all 4 FairRelay origins to Cloudflare Pages using Wrangler.
 *
 * Prereq: run `npx wrangler login` once in your terminal.
 * Usage:  node scripts/deploy_pages.mjs
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const SITES = [
  { project: "fairrelay-hub", dir: "sites/hub" },
  { project: "fairrelay-arbiter", dir: "sites/arbiter" },
  { project: "fairrelay-clinic", dir: "sites/clinic-peer" },
  { project: "fairrelay-coop", dir: "sites/coop-peer" },
];

for (const s of SITES) {
  console.log(`\n=== Deploying ${s.project} (${s.dir}) ===`);
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    [
      "-y",
      "wrangler@4.176.0",
      "pages",
      "deploy",
      ".",
      "--project-name",
      s.project,
      "--branch",
      "main",
    ],
    { cwd: path.join(ROOT, s.dir), stdio: "inherit", shell: process.platform === "win32" }
  );
}

console.log("\n✓ All 4 FairRelay HTTPS origins are live on Cloudflare Pages:");
for (const s of SITES) {
  console.log(`  - https://${s.project}.pages.dev/`);
}
