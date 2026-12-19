import { ArbiterStore, DEFAULT_AUDIT_SCENARIO } from "./store.js";

export class App {
  static page = {
    scenario: structuredClone(DEFAULT_AUDIT_SCENARIO),
    strategy: "nash",
    lastResult: ArbiterStore.evaluate(DEFAULT_AUDIT_SCENARIO, "nash"),
    getState() {
      return {
        oracle: "FairRelay Pareto Arbiter",
        strategy: this.strategy,
        lastResult: this.lastResult,
        sharedBridgeActions: ["get_arbiter_state", "evaluate_fair_split"],
      };
    },
    evaluate(strategy = "nash", scenarioObj = null) {
      const target = scenarioObj || this.scenario;
      this.strategy = strategy;
      this.scenario = target;
      this.lastResult = ArbiterStore.evaluate(target, strategy);
      App.render();
      return this.lastResult;
    },
  };

  static render() {
    if (typeof document === "undefined") return;
    const out = document.querySelector("#arbiter-output");
    const status = document.querySelector("#arbiter-status");
    const res = App.page.lastResult;
    if (out) out.textContent = JSON.stringify(res, null, 2);
    if (status) {
      status.className = `status-banner ${res.auditValid ? "ok" : "bad"}`;
      status.textContent = `✓ Audit ${res.auditValid ? "PASS" : "FAIL"} · Jain Equity: ${res.metrics.jainFairness.toFixed(3)} · Min Floor: ${res.metrics.minCoveragePct}% · +${res.improvementsOverGreedy.jainDeltaPct}% fairer than Greedy`;
    }
  }

  static init() {
    if (typeof document === "undefined") return;
    const input = document.querySelector("#scenario-input");
    if (input) input.value = JSON.stringify(DEFAULT_AUDIT_SCENARIO, null, 2);
    document.querySelector("#btn-run-arbiter")?.addEventListener("click", () => {
      try {
        const parsed = JSON.parse(input.value);
        App.page.evaluate("nash", parsed);
      } catch (err) {
        const status = document.querySelector("#arbiter-status");
        if (status) {
          status.className = "status-banner bad";
          status.textContent = `Invalid JSON: ${err.message}`;
        }
      }
    });
    App.render();
  }
}

if (typeof window !== "undefined") {
  App.init();
}
