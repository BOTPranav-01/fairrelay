import { ClinicStore } from "./store.js";

export class App {
  static page = new ClinicStore();

  static render() {
    if (typeof document === "undefined") return;
    const pub = App.page.getPublicStatus();
    const wrap = document.querySelector("#clinic-table-wrap");
    if (!wrap) return;
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Lot</th><th>Category</th><th>Public Allocatable</th><th>Cold-Chain</th><th>Expiry</th></tr></thead>
        <tbody>
          ${pub.lots
            .map(
              (l) => `<tr>
                <td><strong>${l.label}</strong></td>
                <td class="mono">${l.category}</td>
                <td class="mono text-primary">${l.publicAllocatable} ${l.unit}</td>
                <td>${l.coldChain ? "❄ 2°C–8°C" : "Ambient"}</td>
                <td class="mono ${l.expiryDays <= 10 ? "text-danger" : ""}">${l.expiryDays}d</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>`;
  }
}

if (typeof window !== "undefined") {
  App.render();
}
