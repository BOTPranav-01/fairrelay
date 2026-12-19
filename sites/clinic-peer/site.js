import { App } from "./app.js";

export class AssistantMount {
  static GREETING =
    "I'm the Mercy Community Clinic assistant. I share only public allocatable quantities — outpatient reserve floors stay strictly private in local sly_data.";
  static DIALOGS = {
    hold_clinic_lot: {
      title: "Hold this medical lot?",
      sentence: "This creates a demo hold at Mercy Community Clinic while keeping outpatient reserves untouched.",
      confirm: "Confirm hold",
      decline: "Don't hold",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      const needsKey =
        !booted.engine.mockLLM &&
        !booted.engine.publisherFundedLLM &&
        (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Ready — enter your key in AI model settings below."
          : "Connected to Mercy Community Clinic.";
      }
      if (!needsKey) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      return booted.engine;
    } catch (error) {
      if (status) status.textContent = "Assistant failed to load; public inventory remains readable above.";
      console.error(error);
      return null;
    }
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    if (items.length === 1 && items[0].origin === pageOrigin && items[0].action === "hold_clinic_lot") {
      const problem = App.page.problem(items[0].arguments);
      if (problem) throw new Error(problem);
      return new Promise((resolve) => {
        const dialog = document.createElement("dialog");
        dialog.className = "assistant-review";
        const h = document.createElement("h2");
        h.textContent = AssistantMount.DIALOGS.hold_clinic_lot.title;
        h.tabIndex = -1;
        const p = document.createElement("p");
        p.textContent = `${AssistantMount.DIALOGS.hold_clinic_lot.sentence} Lot: ${items[0].arguments.lotId}, Qty: ${items[0].arguments.quantity}, Coordinator: ${items[0].arguments.coordinatorName}.`;
        const ok = document.createElement("button");
        ok.textContent = AssistantMount.DIALOGS.hold_clinic_lot.confirm;
        ok.addEventListener("click", () => dialog.close("confirm"));
        const no = document.createElement("button");
        no.className = "assistant-decline";
        no.textContent = AssistantMount.DIALOGS.hold_clinic_lot.decline;
        no.addEventListener("click", () => dialog.close("decline"));
        const actions = document.createElement("div");
        actions.className = "dialog-actions";
        actions.append(ok, no);
        dialog.addEventListener("close", () => {
          dialog.remove();
          resolve(dialog.returnValue === "confirm");
        });
        dialog.append(h, p, actions);
        document.body.append(dialog);
        dialog.showModal();
      });
    }
    return AssistantMount.defaultReview(items);
  }
}
if (typeof window !== "undefined") await AssistantMount.start();
