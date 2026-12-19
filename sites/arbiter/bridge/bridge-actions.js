import { ArbiterStore, DEFAULT_AUDIT_SCENARIO } from "../store.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_arbiter_state",
      description: "Read FairRelay Pareto Arbiter's public default audit metrics and fairness benchmark summary. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ArbiterStore.evaluate(DEFAULT_AUDIT_SCENARIO, "nash"),
    });
    actions.register({
      name: "evaluate_fair_split",
      description: "Deterministically benchmark a fair-allocation strategy (nash, leximin, utilitarian, greedy) on the public reference scenario. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          strategy: { type: "string", enum: ["nash", "leximin", "utilitarian", "greedy"] },
        },
      },
      execute: (args = {}) => ArbiterStore.evaluate(DEFAULT_AUDIT_SCENARIO, args.strategy || "nash"),
    });
  }
}
export const registerActions = BridgeActions.registerActions;
