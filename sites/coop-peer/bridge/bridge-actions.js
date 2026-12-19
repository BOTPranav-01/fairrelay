import { CoopStore } from "../store.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_coop_catalog",
      description: "Read Harbor Aid Co-op's public allocatable depot catalog, expiry windows, and lot notes. Never returns crew reserve floors.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => new CoopStore().getPublicCatalog(),
    });
  }
}
export const registerActions = BridgeActions.registerActions;
