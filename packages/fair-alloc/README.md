# `@fairrelay/fair-alloc`

Zero-dependency ESM library for **privacy-preserving, mathematically fair multi-agent resource allocation** on the **Open Agentic Web (MVP Profile 0.3)**.

Built as the reusable community engine behind **[FairRelay](../../README.md)**, usable in any browser or Node.js >= 22 project — zero build step, zero npm dependencies.

## What It Includes

| Module | Capability |
| --- | --- |
| `solver.js` | **Nash Welfare** (proportional fairness), **Leximin** (max-min equity), **Weighted Utilitarian**, **Greedy** baseline, **2D Pareto Frontier** sweep, **Benchmark suite**, and independent **Allocation Verifier** (`verifyAllocation`). |
| `privacy.js` | Deny-by-default `sly_data` allowlist filter, `<140`-char consent-card egress PII scrubber, geographic cell coarsening (`coarsenGeoCell`), and BiDi / Unicode Tag / XML delimiter / indirect prompt-injection quarantine (`quarantineUntrustedText`). |
| `receipt.js` | Canonical JSON + **Web Crypto SHA-256 hash chains** + **ECDSA P-256 signatures** with 1-byte tamper detection (`createReceipt`, `verifyReceipt`, `verifyReceiptChain`). |

## Quickstart

```js
import {
  solveAllocation,
  benchmarkStrategies,
  verifyAllocation,
  quarantineUntrustedText,
  generateSigningKeyPair,
  createReceipt,
  verifyReceipt,
} from "./index.js";

const bench = benchmarkStrategies(scenario);
const plan = solveAllocation(scenario, "nash");
const audit = verifyAllocation(scenario, plan.flows);
// audit.valid === true (zero reserve breaches, zero over-allocations, cold-chain verified)

const keyPair = await generateSigningKeyPair();
const receipt = await createReceipt({ strategy: plan.strategy, metrics: plan.metrics }, { keyPair });
const check = await verifyReceipt(receipt); // { valid: true }
```

## Test

```shell
npm test
```

## License

MIT
