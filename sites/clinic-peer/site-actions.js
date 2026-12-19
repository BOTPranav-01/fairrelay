import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_clinic_status",
      description: "Read Mercy Community Clinic's public allocatable medical lots and cold-chain certification. Never exposes private outpatient reserves or patient notes.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getPublicStatus(),
    });
    actions.register({
      name: "hold_clinic_lot",
      description: "Place a demo hold on a public allocatable clinic lot. The browser asks the visitor to confirm before recording the hold.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["lotId", "quantity", "coordinatorName"],
        properties: {
          lotId: { type: "string", enum: ["lot-clinic-insulin", "lot-clinic-water"] },
          quantity: { type: "integer", minimum: 1, maximum: 48 },
          coordinatorName: { type: "string", minLength: 2, maxLength: 80 },
        },
      },
      execute: async (args) => {
        const res = await App.page.reserveLot(args, { name: args.coordinatorName });
        if (typeof document !== "undefined") App.render();
        return res;
      },
    });
  }
}
export const registerActions = SiteActions.registerActions;
