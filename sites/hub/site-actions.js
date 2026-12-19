import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getHubStateAction());
    actions.register(SiteActions.setScenarioAction());
    actions.register(SiteActions.setStrategyAction());
    actions.register(SiteActions.inspectPrivacyAction());
    actions.register(SiteActions.sealDispatchAction());
  }

  static getHubStateAction() {
    return {
      name: "get_hub_state",
      description:
        "Read the current FairRelay scenario, active allocation strategy, Nash/Leximin/Utilitarian/Greedy benchmark metrics, Pareto summary, site coverage floors, live coarsened weather hazard trigger, peer URLs, and current plan version. Call before answering about metrics or changing/sealing a plan.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static setScenarioAction() {
    return {
      name: "set_scenario",
      description:
        "Switch the active synthetic mutual-aid scenario on the visible FairRelay dashboard. Reversible.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["scenarioId"],
        properties: {
          scenarioId: {
            type: "string",
            enum: App.page.scenarioIds(),
            description: "Scenario ID: heatwave, outage, or shelter.",
          },
        },
      },
      execute: (args) => {
        const res = App.page.setScenario(args.scenarioId);
        if (typeof document !== "undefined") App.render();
        return res;
      },
    };
  }

  static setStrategyAction() {
    return {
      name: "set_strategy",
      description:
        "Switch the deterministic allocation algorithm on the visible FairRelay dashboard (nash, leximin, utilitarian, greedy, or pareto with optional alpha in [0,1]). Reversible.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["strategy"],
        properties: {
          strategy: {
            type: "string",
            enum: ["nash", "leximin", "utilitarian", "greedy", "pareto"],
            description: "Allocation algorithm name.",
          },
          alpha: {
            type: "number",
            minimum: 0,
            maximum: 1,
            description: "Optional Pareto equity weight when strategy is pareto (0=utilitarian, 1=equity).",
          },
        },
      },
      execute: (args) => {
        const res = App.page.setStrategy(args.strategy, args.alpha);
        if (typeof document !== "undefined") App.render();
        return res;
      },
    };
  }

  static inspectPrivacyAction() {
    return {
      name: "inspect_privacy",
      description:
        "Run the deterministic sly_data boundary check and optional Rogue Peer prompt-injection quarantine test without sending any private data externally.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          simulateRogueInjection: {
            type: "boolean",
            description: "If true, tests quarantine against a BiDi/Unicode-Tag/system-override injection sample.",
          },
        },
      },
      execute: (args = {}) => {
        const quarantine = App.page.toggleRogueInjection(Boolean(args.simulateRogueInjection));
        const egress = App.page.inspectSampleEgress();
        if (typeof document !== "undefined") App.render();
        return {
          ok: true,
          slyBoundary: egress.slyBoundary,
          egressBlocked: egress.blockedDraft.blocked,
          exceedsConsent140: egress.blockedDraft.exceedsConsentWindow,
          quarantine,
        };
      },
    };
  }

  static sealDispatchAction() {
    return {
      name: "seal_dispatch_plan",
      description:
        "Seal the current verified allocation plan into a tamper-evident ECDSA P-256 + SHA-256 hash-chained receipt (demo record; no physical cargo moves). Call website_get_hub_state first in the same turn to obtain expectedVersion. The browser asks the visitor to confirm before sealing.",
      effect: "irreversible",
      slyData: {
        reads: ["region_cell"],
        writes: ["last_dispatch_ref"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["coordinatorLabel", "expectedVersion"],
        properties: {
          coordinatorLabel: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Coordinator or team label recorded on the demo receipt.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest version integer returned by website_get_hub_state in this turn.",
          },
        },
      },
      execute: async (args) => {
        const res = await App.page.sealAndDispatch(args);
        if (typeof document !== "undefined") {
          App.activeTab = "receipts";
          App.render();
        }
        return res;
      },
    };
  }
}

export const registerActions = SiteActions.registerActions;
