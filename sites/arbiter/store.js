/**
 * FairRelay Pareto Arbiter (Origin B) — store.js
 * Pure browser/bridge-safe deterministic math oracle (no DOM reads on import!).
 * Anyone can paste supply/demand JSON or call verify_fair_split via Action Bridge.
 */
import { solveAllocation, benchmarkStrategies, verifyAllocation, computeParetoFrontier } from "./vendor/fair-alloc/index.js";

export const DEFAULT_AUDIT_SCENARIO = {
  supplies: [
    { id: "lot-water", sourceId: "coop", sourceName: "Harbor Aid Co-op", category: "water", unit: "cases", available: 150, reserveFloor: 30, coldChain: false, expiryDays: 45, coords: { lat: 37.79, lng: -122.4 } },
    { id: "lot-insulin", sourceId: "clinic", sourceName: "Mercy Clinic", category: "insulin", unit: "kits", available: 48, reserveFloor: 10, coldChain: true, expiryDays: 6, coords: { lat: 37.77, lng: -122.44 } },
  ],
  demands: [
    { id: "d-arena", siteId: "arena", siteName: "Civic Arena", category: "water", unit: "cases", needed: 110, urgency: 1.0, minSafeFloor: 35, coldChainCapable: true, coords: { lat: 37.78, lng: -122.41 } },
    { id: "d-hill", siteId: "hillcrest", siteName: "Hillcrest Senior", category: "water", unit: "cases", needed: 35, urgency: 1.9, minSafeFloor: 18, coldChainCapable: true, coords: { lat: 37.74, lng: -122.46 } },
    { id: "d-east", siteId: "eastside", siteName: "Eastside School", category: "insulin", unit: "kits", needed: 22, urgency: 2.0, minSafeFloor: 10, coldChainCapable: true, coords: { lat: 37.76, lng: -122.38 } },
    { id: "d-hill-i", siteId: "hillcrest", siteName: "Hillcrest Senior", category: "insulin", unit: "kits", needed: 26, urgency: 2.2, minSafeFloor: 12, coldChainCapable: true, coords: { lat: 37.74, lng: -122.46 } },
  ],
};

export class ArbiterStore {
  static evaluate(scenario = DEFAULT_AUDIT_SCENARIO, strategy = "nash") {
    const allowed = ["nash", "leximin", "utilitarian", "greedy"];
    const strat = allowed.includes(strategy) ? strategy : "nash";
    const bench = benchmarkStrategies(scenario);
    const plan = bench.plans[strat];
    const audit = verifyAllocation(scenario, plan.flows);
    const frontier = computeParetoFrontier(scenario, 7);
    return {
      ok: true,
      oracle: "FairRelay Pareto Arbiter (MVP Profile 0.3)",
      strategy: strat,
      auditValid: audit.valid,
      violationCount: audit.violationCount,
      metrics: plan.metrics,
      benchmarkSummary: bench.summary,
      improvementsOverGreedy: bench.improvementsOverGreedy,
      paretoPoints: frontier.filter((p) => !p.dominated),
      demoNotice: "Deterministic math oracle — no LLM computes numbers.",
    };
  }

  static verifyCustom(scenario, flows = []) {
    return {
      ok: true,
      oracle: "FairRelay Pareto Arbiter",
      ...verifyAllocation(scenario, flows),
    };
  }
}
