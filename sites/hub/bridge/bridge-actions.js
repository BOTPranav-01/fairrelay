import { FairRelayStore } from "../app.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_hub_state",
      description:
        "Read FairRelay Hub's public active scenario, strategy, Nash/Leximin/Utilitarian/Greedy fairness metrics, and public peer links. Changes nothing and exposes no private reserves.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => new FairRelayStore().getState(),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
