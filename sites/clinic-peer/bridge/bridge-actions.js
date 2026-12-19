import { ClinicStore } from "../store.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_clinic_status",
      description: "Read Mercy Community Clinic's public allocatable medical lots and cold-chain status. Private outpatient reserves are never returned.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => new ClinicStore().getPublicStatus(),
    });
  }
}
export const registerActions = BridgeActions.registerActions;
