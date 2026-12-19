/**
 * FairRelay Hub — charts.js
 * Hand-crafted, crisp, responsive SVG visualizations (zero external chart library!).
 *   1. Live Multi-Origin Allocation Network Map (animated flows + privacy cell grid)
 *   2. Interactive 2D Pareto Frontier (Coverage Utility vs. Jain Equity Index)
 *   3. Strategy Benchmark Comparison Bars (Greedy vs. Utilitarian vs. Leximin vs. Nash)
 */

function escapeXml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const NODE_POSITIONS = {
  coop: { x: 112, y: 100, label: "Harbor Aid Co-op", sub: "Origin D · Supply Depot", color: "#B45309", kind: "supply" },
  clinic: { x: 112, y: 290, label: "Mercy Clinic", sub: "Origin C · Med Supply", color: "#0B6E4F", kind: "supply" },
  arbiter: { x: 378, y: 195, label: "Pareto Arbiter", sub: "Origin B · Nash Math", color: "#1D4E89", kind: "arbiter" },
  arena: { x: 622, y: 80, label: "Civic Arena", sub: "Large Shelter · Urgency 1.0", color: "#334155", kind: "demand" },
  eastside: { x: 622, y: 162, label: "Eastside School", sub: "Pediatric Hub · Urgency 1.4–2.0", color: "#334155", kind: "demand" },
  hillcrest: { x: 622, y: 244, label: "Hillcrest Senior", sub: "High-Risk Elders · Urgency 1.9–2.2", color: "#334155", kind: "demand" },
  annex: { x: 622, y: 326, label: "South Annex", sub: "No Cold-Chain · Guarded", color: "#64748B", kind: "demand" },
};

const CAT_COLORS = {
  water: "#0E7490",
  cooling_kits: "#B45309",
  insulin: "#0B6E4F",
  battery_packs: "#4338CA",
  blankets: "#6D28D9",
  meals: "#C2410C",
};

export function renderNetworkMapSvg(plan, options = {}) {
  const siteCoverage = new Map((plan.siteSummaries || []).map((s) => [s.siteId, s]));
  const selectedStrategy = plan.strategy || "nash";
  const rogueActive = Boolean(options.rogueActive);

  // Aggregate supply -> site flows for cleaner visual arcs
  const agg = new Map();
  for (const f of plan.flows || []) {
    const key = `${f.sourceId}->${f.siteId}`;
    const cur = agg.get(key) || { sourceId: f.sourceId, siteId: f.siteId, totalQty: 0, categories: new Set() };
    cur.totalQty += f.quantity;
    cur.categories.add(f.category);
    agg.set(key, cur);
  }
  const edges = [...agg.values()];
  const maxQty = Math.max(1, ...edges.map((e) => e.totalQty));

  // Supply -> Arbiter inbound arcs (showing private reserves stay behind dashed lock ring)
  const inboundArcs = ["coop", "clinic"]
    .map((id) => {
      const s = NODE_POSITIONS[id];
      const a = NODE_POSITIONS.arbiter;
      const sx = s.x + 74;
      const ax = a.x - 62;
      const mx = (sx + ax) / 2;
      const my = (s.y + a.y) / 2 + (id === "coop" ? -24 : 24);
      const isRogue = rogueActive && id === "coop";
      const labelText = isRogue ? "QUARANTINED" : "sly_data locked ✓";
      const pillW = isRogue ? 92 : 98;
      return `
        <path d="M ${sx} ${s.y} Q ${mx} ${my} ${ax} ${a.y}"
          fill="none" stroke="${isRogue ? "#B9382C" : "#94A3B8"}" stroke-width="${isRogue ? 2.8 : 2}"
          stroke-dasharray="${isRogue ? "4 4" : "6 5"}" class="flow-arc ${isRogue ? "rogue-arc" : ""}" />
        <rect x="${mx - pillW / 2}" y="${my - 11}" width="${pillW}" height="19" rx="9.5"
          fill="${isRogue ? "#FDECEB" : "#FFFFFF"}" stroke="${isRogue ? "#B9382C" : "#CBD5E1"}" stroke-width="1" />
        <text x="${mx}" y="${my + 2.5}" text-anchor="middle" class="arc-tag"
          fill="${isRogue ? "#B9382C" : "#334155"}">${labelText}</text>
      `;
    })
    .join("");

  // Arbiter -> Recipient demand arcs
  const outboundArcs = [...new Set(edges.map((e) => e.siteId))]
    .map((siteId) => {
      const dest = NODE_POSITIONS[siteId];
      if (!dest) return "";
      const total = edges.filter((e) => e.siteId === siteId).reduce((acc, e) => acc + e.totalQty, 0);
      const cats = [...new Set(edges.filter((e) => e.siteId === siteId).flatMap((e) => [...e.categories]))];
      const stroke = CAT_COLORS[cats[0]] || "#0B6E4F";
      const width = 2 + (total / maxQty) * 4.5;
      const a = NODE_POSITIONS.arbiter;
      const mx = (a.x + dest.x) / 2;
      const my = (a.y + dest.y) / 2;
      const cov = siteCoverage.get(siteId);
      const isStarved = cov && cov.coveragePct < 20;
      return `
        <path d="M ${a.x + 62} ${a.y} Q ${mx} ${my} ${dest.x - 84} ${dest.y}"
          fill="none" stroke="${isStarved ? "#B9382C" : stroke}" stroke-width="${width.toFixed(1)}"
          stroke-opacity="${isStarved ? 0.35 : 0.85}" stroke-linecap="round" class="flow-arc-live" />
        <rect x="${mx - 24}" y="${my - 10}" width="48" height="20" rx="10" fill="#FFFFFF" stroke="${isStarved ? "#B9382C" : stroke}" stroke-width="1.2" />
        <text x="${mx}" y="${my + 4}" text-anchor="middle" class="arc-qty" fill="${isStarved ? "#B9382C" : "#111820"}">${total}</text>
      `;
    })
    .join("");

  // Render supply nodes
  const supplyNodes = ["coop", "clinic"]
    .map((id) => {
      const n = NODE_POSITIONS[id];
      const isRogue = rogueActive && id === "coop";
      const used = (plan.supplyUsage || []).filter((u) => u.sourceId === id).reduce((a, u) => a + u.used, 0);
      const reserve = (plan.supplyUsage || []).filter((u) => u.sourceId === id).reduce((a, u) => a + u.reserveFloor, 0);
      return `
        <g class="map-node" data-node="${id}" transform="translate(${n.x}, ${n.y})">
          <rect x="-74" y="-36" width="148" height="72" rx="12" fill="#FFFFFF"
            stroke="${isRogue ? "#B9382C" : n.color}" stroke-width="${isRogue ? 2.5 : 1.8}" filter="url(#cardShadow)" />
          <rect x="-74" y="-36" width="6" height="72" rx="3" fill="${isRogue ? "#B9382C" : n.color}" />
          <text x="-58" y="-12" class="node-title">${escapeXml(n.label)}</text>
          <text x="-58" y="4" class="node-sub">${escapeXml(n.sub)}</text>
          <text x="-58" y="23" class="node-metric" fill="${isRogue ? "#B9382C" : n.color}">${isRogue ? "Quarantined" : `Sent ${used} · Reserve ${reserve}🔒`}</text>
        </g>
      `;
    })
    .join("");

  // Render center arbiter node
  const a = NODE_POSITIONS.arbiter;
  const arbiterNode = `
    <g class="map-node" data-node="arbiter" transform="translate(${a.x}, ${a.y})">
      <circle r="70" fill="none" stroke="#1D4E89" stroke-opacity="0.18" stroke-width="1.5" stroke-dasharray="4 4" />
      <rect x="-62" y="-44" width="124" height="88" rx="16" fill="#0F2942" stroke="#1D4E89" stroke-width="2" filter="url(#cardShadow)" />
      <text x="0" y="-17" text-anchor="middle" class="arb-kicker">ORIGIN B · ARBITER</text>
      <text x="0" y="3" text-anchor="middle" class="arb-title">${escapeXml(selectedStrategy.toUpperCase())}</text>
      <text x="0" y="21" text-anchor="middle" class="arb-sub">Jain ${(plan.metrics.jainFairness * 100).toFixed(1)}%</text>
      <text x="0" y="35" text-anchor="middle" class="arb-sub">Min ${plan.metrics.minCoveragePct}%</text>
    </g>
  `;

  // Render recipient demand nodes
  const demandNodes = ["arena", "eastside", "hillcrest", "annex"]
    .map((id) => {
      const n = NODE_POSITIONS[id];
      const cov = siteCoverage.get(id) || { coveragePct: 0, allocated: 0, needed: 0, floorFailures: 0 };
      const barColor =
        cov.coveragePct >= 75 ? "#0B6E4F" : cov.coveragePct >= 45 ? "#B45309" : "#B9382C";
      const barW = Math.max(0, Math.min(132, (cov.coveragePct / 100) * 132));
      return `
        <g class="map-node" data-node="${id}" transform="translate(${n.x}, ${n.y})">
          <rect x="-84" y="-30" width="168" height="60" rx="11" fill="#FFFFFF" stroke="${cov.floorFailures > 0 ? "#B9382C" : "#D6D1C7"}" stroke-width="${cov.floorFailures > 0 ? 1.8 : 1.2}" filter="url(#cardShadow)" />
          <text x="-70" y="-10" class="node-title">${escapeXml(n.label)}</text>
          <text x="-70" y="5" class="node-sub">${cov.allocated}/${cov.needed} units · ${cov.coveragePct}%</text>
          <rect x="-70" y="13" width="132" height="6" rx="3" fill="#EAE6DE" />
          <rect x="-70" y="13" width="${barW.toFixed(1)}" height="6" rx="3" fill="${barColor}" />
          ${cov.floorFailures > 0 ? `<circle cx="70" cy="-16" r="6" fill="#B9382C" /><text x="70" y="-12.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFF">!</text>` : ""}
        </g>
      `;
    })
    .join("");

  return `
    <svg viewBox="0 0 740 390" class="network-svg" role="img" aria-label="Multi-origin FairRelay allocation graph">
      <defs>
        <pattern id="geoGrid" width="38" height="38" patternUnits="userSpaceOnUse">
          <path d="M 38 0 L 0 0 0 38" fill="none" stroke="#E6E1D7" stroke-width="0.8" />
        </pattern>
        <filter id="cardShadow" x="-15%" y="-15%" width="130%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#111820" flood-opacity="0.07" />
        </filter>
      </defs>
      <rect width="740" height="390" rx="14" fill="#FAF8F4" />
      <rect width="740" height="390" rx="14" fill="url(#geoGrid)" />
      <text x="18" y="24" class="grid-badge">0.1° COARSENED PRIVACY GRID · NO EXACT GPS LEAVES BROWSER</text>
      <text x="722" y="24" text-anchor="end" class="grid-badge">COLD-CHAIN ENFORCED · ZERO RESERVE BREACH</text>
      ${inboundArcs}
      ${outboundArcs}
      ${supplyNodes}
      ${arbiterNode}
      ${demandNodes}
    </svg>
  `;
}

export function renderParetoSvg(frontier, currentMetrics) {
  if (!frontier || !frontier.length) return "";
  const w = 420;
  const h = 235;
  const pad = { l: 48, r: 22, t: 20, b: 38 };
  const xs = frontier.map((p) => p.jainFairness);
  const ys = frontier.map((p) => p.weightedUtility);
  const minX = Math.max(0.5, Math.min(...xs, currentMetrics.jainFairness) - 0.04);
  const maxX = Math.min(1.0, Math.max(...xs, currentMetrics.jainFairness) + 0.02);
  const minY = Math.max(0, Math.min(...ys, currentMetrics.weightedUtility) - 20);
  const maxY = Math.max(...ys, currentMetrics.weightedUtility) + 20;

  const sx = (v) => pad.l + ((v - minX) / Math.max(0.001, maxX - minX)) * (w - pad.l - pad.r);
  const sy = (v) => h - pad.b - ((v - minY) / Math.max(0.001, maxY - minY)) * (h - pad.t - pad.b);

  const linePath = frontier
    .map((p, i) => `${i === 0 ? "M" : "L"} ${sx(p.jainFairness).toFixed(1)} ${sy(p.weightedUtility).toFixed(1)}`)
    .join(" ");

  const dots = frontier
    .map(
      (p) => `
      <circle cx="${sx(p.jainFairness).toFixed(1)}" cy="${sy(p.weightedUtility).toFixed(1)}"
        r="${p.dominated ? 4 : 5.5}" fill="${p.dominated ? "#94A3B8" : "#1D4E89"}" stroke="#FFFFFF" stroke-width="1.5">
        <title>α=${p.alpha.toFixed(2)} · Jain ${(p.jainFairness * 100).toFixed(1)}% · Utility ${p.weightedUtility} · Min Floor ${p.minCoveragePct}%</title>
      </circle>`
    )
    .join("");

  const curX = sx(currentMetrics.jainFairness);
  const curY = sy(currentMetrics.weightedUtility);

  return `
    <svg viewBox="0 0 ${w} ${h}" class="pareto-svg" role="img" aria-label="Pareto frontier of weighted utility versus Jain equity">
      <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${h - pad.b}" stroke="#CBD5E1" stroke-width="1.2" />
      <line x1="${pad.l}" y1="${h - pad.b}" x2="${w - pad.r}" y2="${h - pad.b}" stroke="#CBD5E1" stroke-width="1.2" />
      <path d="${linePath}" fill="none" stroke="#1D4E89" stroke-width="2.2" stroke-opacity="0.7" />
      ${dots}
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="9" fill="#0B6E4F" fill-opacity="0.18" />
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5.5" fill="#0B6E4F" stroke="#FFFFFF" stroke-width="2">
        <title>Active Plan · Jain ${(currentMetrics.jainFairness * 100).toFixed(1)}% · Utility ${currentMetrics.weightedUtility}</title>
      </circle>
      <text x="${(pad.l + w - pad.r) / 2}" y="${h - 10}" text-anchor="middle" class="axis-label">Jain's Equity Index (higher = fairer) →</text>
      <text x="14" y="${(pad.t + h - pad.b) / 2}" text-anchor="middle" transform="rotate(-90 14 ${(pad.t + h - pad.b) / 2})" class="axis-label">Urgency-Weighted Utility →</text>
      <text x="${pad.l}" y="${h - pad.b + 14}" text-anchor="middle" class="tick-label">${minX.toFixed(2)}</text>
      <text x="${w - pad.r}" y="${h - pad.b + 14}" text-anchor="middle" class="tick-label">${maxX.toFixed(2)}</text>
      <text x="${pad.l - 6}" y="${h - pad.b + 4}" text-anchor="end" class="tick-label">${Math.round(minY)}</text>
      <text x="${pad.l - 6}" y="${pad.t + 6}" text-anchor="end" class="tick-label">${Math.round(maxY)}</text>
    </svg>
  `;
}

export function renderBenchmarkBarsHtml(bench, activeStrategy) {
  const labels = {
    greedy: "Greedy (FIFO)",
    utilitarian: "Utilitarian",
    leximin: "Leximin",
    nash: "Nash Welfare ★",
  };
  return bench.summary
    .map((row) => {
      const isActive = row.strategy === activeStrategy;
      const isNash = row.strategy === "nash";
      return `
        <tr class="${isActive ? "bench-active" : ""}">
          <td><strong>${labels[row.strategy]}</strong></td>
          <td>
            <div class="mini-bar"><span style="width:${(row.jainFairness * 100).toFixed(1)}%; background:${isNash ? "#0B6E4F" : row.strategy === "greedy" ? "#B9382C" : "#1D4E89"}"></span></div>
            <span class="mono">${row.jainFairness.toFixed(3)}</span>
          </td>
          <td class="mono ${row.minCoveragePct < 15 ? "text-danger" : ""}">${row.minCoveragePct.toFixed(1)}%</td>
          <td class="mono">${row.weightedUtility.toFixed(0)}</td>
          <td class="mono">${row.safetyFloorsMet}</td>
        </tr>
      `;
    })
    .join("");
}
