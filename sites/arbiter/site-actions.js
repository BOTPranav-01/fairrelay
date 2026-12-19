import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_arbiter_state",
      description:
        "Read the Pareto Arbiter's latest deterministic fairness audit metrics, benchmark comparison, and shared bridge capabilities.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "evaluate_fair_split",
      description:
        "Run the deterministic fair-allocation solver (nash, leximin, utilitarian, or greedy) on the active scenario and return verified Jain equity, Gini, min coverage floor, and Greedy delta.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          strategy: {
            type: "string",
            enum: ["nash", "leximin", "utilitarian", "greedy"],
            description: "Fairness strategy to evaluate.",
          },
        },
      },
      execute: (args = {}) => App.page.evaluate(args.strategy || "nash"),
    });
  }
}
export const registerActions = SiteActions.registerActions;
