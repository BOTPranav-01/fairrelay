export class AssistantMount {
  static GREETING =
    "I'm the FairRelay Pareto Arbiter. I compute and verify deterministic Nash Welfare, Leximin, Utilitarian, and Greedy fairness metrics — no LLM does math here.";

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      const needsKey =
        !booted.engine.mockLLM &&
        !booted.engine.publisherFundedLLM &&
        (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Ready — enter your key in AI model settings below."
          : "Connected to FairRelay Pareto Arbiter.";
      }
      if (!needsKey) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      return booted.engine;
    } catch (error) {
      if (status) status.textContent = "Assistant failed to load; the deterministic oracle above remains usable.";
      console.error(error);
      return null;
    }
  }
}
if (typeof window !== "undefined") await AssistantMount.start();
