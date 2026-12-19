/**
 * scripts/serve_all.mjs
 * Serves all 4 FairRelay origins locally on distinct hostnames/ports with full CORS headers
 * (so cookies & localStorage stay isolated across origins, matching production HTTPS).
 */
import { spawn } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SERVE =
  "C:\\Users\\BOTPr\\.gemini\\antigravity\\brain\\d1cde82c-9cb6-4b84-9ada-47ea96e7e24c\\scratch\\agentic-web-ref\\skills\\agentify-website\\scripts\\serve_site.mjs";

const SERVERS = [
  { name: "Hub", dir: "sites/hub", args: ["--host", "127.0.0.1", "--port", "8090"] },
  { name: "Arbiter", dir: "sites/arbiter", args: ["--host", "127.0.0.1", "--port", "8091"] },
  { name: "Clinic", dir: "sites/clinic-peer", args: ["--host", "localhost", "--port", "8092"] },
  { name: "Co-op", dir: "sites/coop-peer", args: ["--host", "::1", "--port", "8093"] },
];

const procs = SERVERS.map((s) => {
  console.log(`Starting ${s.name}: ${s.dir} (${s.args.join(" ")})`);
  const p = spawn(process.execPath, [SERVE, path.join(ROOT, s.dir), ...s.args], { stdio: "inherit" });
  return p;
});

process.on("SIGINT", () => {
  for (const p of procs) p.kill();
  process.exit(0);
});
