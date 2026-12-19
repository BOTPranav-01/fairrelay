# FairRelay — Privacy-Preserving Multi-Origin Fair-Allocation Network

> **Open Agentic Web Challenge Submission (MVP Profile 0.3)**
> *Fair mutual-aid matching across autonomous community sites — private data stays strictly in local `sly_data`, deterministic **Nash Welfare** math guarantees equity, and every dispatch is sealed with Web Crypto **ECDSA P-256 + SHA-256** receipts.*

---

## Why FairRelay Only Works on the Open Agentic Web

During heatwaves, blackouts, and shelter overflows, clinics, supply co-ops, and schools face an impossible dilemma: they must coordinate urgent shared supplies **without surrendering vulnerable patient counts, private donor caps, or non-negotiable local reserve floors** to a single centralized platform.

**FairRelay** solves this through **4 independent Open Agentic Web origins** executing directly inside the visitor's browser (with zero backend server required):

1. **FairRelay Coordinator Hub (`sites/hub`, Origin A)** — 3-agent Neuro SAN network (`fairrelay_coordinator`, `equity_analyst`, `dispatch_guard`) with live **Open-Meteo weather hazard integration** (coarsened `0.1°` privacy cell), animated SVG multi-origin allocation graph, interactive **2D Pareto Frontier**, side-by-side **Greedy vs. Utilitarian vs. Leximin vs. Nash Welfare** benchmark, editable stress-test tables, `sly_data` egress inspector, **Rogue Peer Injection Quarantine**, and ECDSA P-256 receipt chain with 1-byte tamper testing.
2. **FairRelay Pareto Arbiter (`sites/arbiter`, Origin B)** — Independent public math & audit oracle (`arbiter_front`, `audit_explainer`). Shares `get_arbiter_state` and `evaluate_fair_split` with **every site on the web** (`callerOrigins: ["*"]`).
3. **Mercy Community Clinic (`sites/clinic-peer`, Origin C)** — Autonomous health supply peer (`clinic_steward`, `inventory_guard`) locking outpatient insulin reserve minimums strictly inside local `sly_data`.
4. **Harbor Aid Co-op (`sites/coop-peer`, Origin D)** — Autonomous cold-chain relief depot (`coop_steward`, `expiry_checker`) with expiry-aware inventory and a **toggleable Rogue Prompt-Injection Trap** embedding BiDi overrides, Unicode Tags, XML tags, and override instructions to prove deterministic quarantine.

---

## Reusable Community Building Block: `@fairrelay/fair-alloc`

Located in [`packages/fair-alloc/`](packages/fair-alloc/) — **MIT-licensed, zero dependencies, works in Node.js 22+ and any browser**:

- **`solver.js`**: `solveAllocation` (`nash`, `leximin`, `utilitarian`, `greedy`, `pareto`), `computeParetoFrontier`, `benchmarkStrategies`, `verifyAllocation`, `jainFairnessIndex`, `giniCoefficient`.
- **`privacy.js`**: `filterSlyData` (deny-by-default; wildcards fail closed), `inspectEgressRequest` (PII scrub + `<140`-char consent-card check), `coarsenGeoCell`, and `quarantineUntrustedText` (BiDi Trojan Source + Unicode Tag stego + XML delimiter + indirect prompt-injection defense).
- **`receipt.js`**: Canonical JSON, SHA-256 hash chaining, ECDSA P-256 signing, and 1-byte tamper detection (`verifyReceiptChain`).

---

## Quickstart (Local Multi-Origin)

```shell
# 1. Run package unit, privacy, red-team & cryptographic tamper tests
node --test packages/fair-alloc/test/fair-alloc.test.mjs

# 2. Rebuild & validate all 4 Neuro SAN networks + CORS bridges + A2A cards
node scripts/build_all.mjs

# 3. Serve all 4 sites on distinct local origins with full CORS headers
node scripts/serve_all.mjs
```

Open:
- Hub: `http://127.0.0.1:8090/`
- Arbiter Oracle: `http://127.0.0.1:8091/`
- Mercy Clinic: `http://localhost:8092/`
- Harbor Aid Co-op: `http://[::1]:8093/`

### Switch to Production HTTPS Origins

```shell
node scripts/set_origins.mjs \
  --arbiter https://your-arbiter.example \
  --clinic  https://your-clinic.example \
  --coop    https://your-coop.example
node scripts/build_all.mjs
```

---

## Security & Conformance Highlights

- **Stage 1 Conformance (`conformance/check_site.mjs`)**: Verified across files, CORS, resolved data-only JSON, multi-agent graph, grounded actions, irreversible confirmation gating, partner consent cards, and browser-only BYOK key isolation.
- **Zero Server Key Handling**: Visitor API keys (Otari, OpenRouter, OpenAI, Gemini, Anthropic, Ollama) stay strictly in the browser and go only to the chosen LLM router.
- **Explicit `sly_data` Allowlists**: `allow.to_downstream`, `allow.from_downstream`, and `allow.to_upstream` name explicit fields only (never `true` or `"*"`).
- **Human-Owned Irreversible Actions**: `seal_dispatch_plan`, `hold_clinic_lot`, and `hold_coop_lot` run read-only preflights and wait for native `<dialog>` confirmation before executing.
- **Synthetic Data Disclosure**: All facility inventories, reserve floors, and demand counts are synthetic demo data; live weather triggers come from the public Open-Meteo API on a coarsened `0.1°` privacy cell.

---

## License

MIT
