/**
 * scripts/build_all.mjs
 * Syncs @fairrelay/fair-alloc, official runtime, assistant.css, _headers, and
 * A2A agent-card.json into all 4 FairRelay origins, then runs the official
 * build_network.mjs compiler & validator on every site.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKILL_DIR =
  process.env.AGENTIC_WEB_SKILL_DIR ||
  "C:\\Users\\BOTPr\\.gemini\\antigravity\\brain\\d1cde82c-9cb6-4b84-9ada-47ea96e7e24c\\scratch\\agentic-web-ref\\skills\\agentify-website";

const SITES = [
  { dir: "hub", hocon: "fairrelay_hub.hocon", name: "FairRelay Coordinator Hub", desc: "Privacy-preserving mutual-aid fair-allocation hub (Nash Welfare, Pareto frontier, ECDSA P-256 receipts)." },
  { dir: "arbiter", hocon: "fair_arbiter.hocon", name: "FairRelay Pareto Arbiter", desc: "Independent public math oracle benchmarking Greedy, Utilitarian, Leximin, and Nash Welfare allocations." },
  { dir: "clinic-peer", hocon: "mercy_clinic.hocon", name: "Mercy Community Clinic", desc: "Autonomous health supply peer protecting outpatient reserves in local sly_data." },
  { dir: "coop-peer", hocon: "harbor_coop.hocon", name: "Harbor Aid Co-op", desc: "Autonomous cold-chain supply depot peer with expiry tracking and red-team trap toggle." },
];

function copyDir(src, dst) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(src, dst, { recursive: true });
}

const pkgSrc = path.join(ROOT, "packages", "fair-alloc");
const runtimeSrc = path.join(SKILL_DIR, "runtime");
const assistantCssSrc = path.join(SKILL_DIR, "templates", "assistant.css");
const hubHeaders = fs.readFileSync(path.join(ROOT, "sites", "hub", "_headers"), "utf8");
const hubStyles = fs.readFileSync(path.join(ROOT, "sites", "hub", "styles.css"), "utf8");

for (const site of SITES) {
  const siteDir = path.join(ROOT, "sites", site.dir);
  // Sync zero-dep @fairrelay/fair-alloc browser modules
  const vendorDir = path.join(siteDir, "vendor", "fair-alloc");
  fs.mkdirSync(vendorDir, { recursive: true });
  for (const file of ["index.js", "solver.js", "privacy.js", "receipt.js"]) {
    fs.copyFileSync(path.join(pkgSrc, file), path.join(vendorDir, file));
  }
  // Sync official unchanged reference runtime & assistant.css
  copyDir(runtimeSrc, path.join(siteDir, "runtime"));
  fs.copyFileSync(assistantCssSrc, path.join(siteDir, "assistant.css"));
  // Sync shared stylesheet & CORS headers to peer sites
  if (site.dir !== "hub") {
    fs.writeFileSync(path.join(siteDir, "styles.css"), hubStyles, "utf8");
    fs.writeFileSync(path.join(siteDir, "_headers"), hubHeaders, "utf8");
  }
  // Write A2A Agent Card (spec §3.3 optional discovery metadata)
  const wellKnown = path.join(siteDir, ".well-known");
  fs.mkdirSync(wellKnown, { recursive: true });
  fs.writeFileSync(
    path.join(wellKnown, "agent-card.json"),
    JSON.stringify(
      {
        name: site.name,
        description: site.desc,
        protocol: "open-agentic-web-mvp-0.3",
        manifest: "./agent-manifest.json",
        capabilities: { streaming: true, byok: true, corsBridge: true },
        license: "MIT",
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  // Compile HOCON -> resolved .network.json & generate bridge/action-bridge.html + discovery files
  const buildScript = path.join(SKILL_DIR, "scripts", "build_network.mjs");
  console.log(`\n=== Building ${site.dir} (${site.hocon}) ===`);
  execFileSync(
    process.execPath,
    [buildScript, path.join(siteDir, site.hocon), "--manifest", path.join(siteDir, "agent-manifest.json")],
    { stdio: "inherit" }
  );
}

console.log("\n✓ All 4 FairRelay origins built and validated cleanly.");
