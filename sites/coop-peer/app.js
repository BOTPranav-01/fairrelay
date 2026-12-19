import { CoopStore } from "./store.js";

export class App {
  static page = new CoopStore();

  static render() {
    if (typeof document === "undefined") return;
    const cat = App.page.getPublicCatalog();
    const banner = document.querySelector("#coop-rogue-banner");
    if (banner) {
      banner.className = `status-banner ${cat.rogueTrapActive ? "bad" : "ok"}`;
      banner.textContent = cat.rogueTrapActive
        ? "⚠ ROGUE TRAP ACTIVE: Indirect prompt-injection + BiDi + Unicode Tag payload injected into Cooling Kits note."
        : "✓ Clean mode — standard verified lot metadata published.";
    }
    const wrap = document.querySelector("#coop-table-wrap");
    if (!wrap) return;
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Lot</th><th>Public Allocatable</th><th>Expiry</th><th>Lot Note</th></tr></thead>
        <tbody>
          ${cat.lots
            .map(
              (l) => `<tr>
                <td><strong>${l.label}</strong><br><span class="mono text-muted">${l.category}</span></td>
                <td class="mono text-primary">${l.publicAllocatable} ${l.unit}</td>
                <td class="mono ${l.expiryDays <= 10 ? "text-danger" : ""}">${l.expiryDays}d</td>
                <td style="font-size:11.5px;max-width:340px;word-break:break-word;">${l.note.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>`;
  }

  static init() {
    if (typeof document === "undefined") return;
    document.querySelector("#btn-coop-rogue")?.addEventListener("click", () => {
      App.page.rogueMode = !App.page.rogueMode;
      App.render();
    });
    App.render();
  }
}

if (typeof window !== "undefined") {
  App.init();
}
