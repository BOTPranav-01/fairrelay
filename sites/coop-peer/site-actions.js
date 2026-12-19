import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_coop_catalog",
      description: "Read Harbor Aid Co-op's public allocatable depot catalog, expiry windows, and lot metadata. Never exposes crew reserve floors.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getPublicCatalog(),
    });
    actions.register({
      name: "hold_coop_lot",
      description: "Place a demo hold on a public allocatable depot lot. The browser asks the visitor to confirm first.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lotId", "quantity", "coordinatorName"],
        properties: {
          lotId: { type: "string", enum: ["lot-coop-water", "lot-coop-cooling", "lot-coop-battery"] },
          quantity: { type: "integer", minimum: 1, maximum: 150 },
          coordinatorName: { type: "string", minLength: 2, maxLength: 80 },
        },
      },
      execute: (args) => {
        const err = App.page.problem(args);
        if (err) return { ok: false, reason: err };
        const res = App.page.submit(args, { name: args.coordinatorName });
        if (typeof document !== "undefined") App.render();
        return { ok: true, ...res };
      },
    });
  }
}
export const registerActions = SiteActions.registerActions;
