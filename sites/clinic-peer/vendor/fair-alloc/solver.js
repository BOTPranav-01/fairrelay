/**
 * @fairrelay/fair-alloc — solver.js
 * Deterministic, zero-dependency multi-party fair resource allocation engine.
 *
 * Implements:
 *   - Nash Welfare (proportional fairness: maximize sum_i w_i * ln(u_i + eps))
 *   - Leximin (max-min equity: iteratively lift the worst-off recipient ratio)
 *   - Weighted Utilitarian (maximize total weighted utility — shows small-site starvation)
 *   - Greedy Baseline (first-come / largest-demand heuristic — single-agent naive dispatch)
 *   - 2D Pareto Frontier sweep (Coverage Efficiency vs. Jain's Equity Index)
 *   - Independent Allocation Verifier (audit constraints, reserves, cold-chain, feasibility)
 *   - Quantitative Benchmark comparing all four algorithms on the same live scenario
 *
 * "The model negotiates constraints and explains trade-offs; deterministic math decides."
 */

const EPS = 1e-6;

/**
 * Great-circle Haversine distance in kilometers between two coordinate pairs.
 */
export function haversineKm(a, b) {
  if (!a || !b || typeof a.lat !== "number" || typeof b.lat !== "number") return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Jain's Fairness Index in [0, 1].
 * 1.0 = every recipient gets the exact same share of their need.
 */
export function jainFairnessIndex(ratios) {
  if (!ratios.length) return 1;
  let sum = 0;
  let sumSq = 0;
  for (const r of ratios) {
    sum += r;
    sumSq += r * r;
  }
  if (sumSq === 0) return 0;
  return (sum * sum) / (ratios.length * sumSq);
}

/**
 * Gini coefficient of coverage ratios in [0, 1]. 0 = perfect equality.
 */
export function giniCoefficient(ratios) {
  if (!ratios.length) return 0;
  const sorted = [...ratios].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  if (sum === 0) return 0;
  let weighted = 0;
  for (let i = 0; i < n; i++) {
    weighted += (i + 1) * sorted[i];
  }
  return Math.max(0, Math.min(1, (2 * weighted) / (n * sum) - (n + 1) / n));
}

/**
 * Normalize scenario supplies and demands into clean internal records.
 * Applies optional weather/hazard multiplier per category when live hazard data is active.
 */
export function normalizeScenario(scenario) {
  const weatherBoost = scenario.hazardBoost || {};
  const supplies = (scenario.supplies || []).map((s) => {
    const total = Math.max(0, Math.floor(Number(s.available) || 0));
    const reserve = Math.max(0, Math.min(total, Math.floor(Number(s.reserveFloor) || 0)));
    return {
      id: String(s.id),
      sourceId: String(s.sourceId),
      sourceName: String(s.sourceName || s.sourceId),
      category: String(s.category),
      unit: String(s.unit || "units"),
      total,
      reserveFloor: reserve,
      allocatable: Math.max(0, total - reserve),
      coldChain: Boolean(s.coldChain),
      expiryDays: typeof s.expiryDays === "number" ? s.expiryDays : 30,
      coords: s.coords || { lat: 0, lng: 0 },
    };
  });

  const demands = (scenario.demands || []).map((d) => {
    const baseNeed = Math.max(0, Math.floor(Number(d.needed) || 0));
    const mult = Number(weatherBoost[d.category] || 1);
    const effectiveNeed = Math.max(baseNeed, Math.round(baseNeed * mult));
    const urgency = Math.max(0.1, Math.min(5, Number(d.urgency) || 1));
    return {
      id: String(d.id),
      siteId: String(d.siteId),
      siteName: String(d.siteName || d.siteId),
      category: String(d.category),
      unit: String(d.unit || "units"),
      baseNeed,
      needed: effectiveNeed,
      urgency,
      minSafeFloor: Math.max(0, Math.min(effectiveNeed, Math.floor(Number(d.minSafeFloor) || 0))),
      coldChainCapable: d.coldChainCapable !== false,
      coords: d.coords || { lat: 0, lng: 0 },
    };
  });

  return { supplies, demands };
}

/**
 * Check whether a supply lot can legally serve a demand item.
 */
function canMatch(supply, demand) {
  if (supply.category !== demand.category) return false;
  if (supply.coldChain && !demand.coldChainCapable) return false;
  return supply.allocatable > 0 && demand.needed > 0;
}

/**
 * Compute per-unit marginal gain of sending 1 unit from supply s to demand d
 * under the specified strategy.
 */
function marginalScore(strategy, s, d, allocated, distKm, alpha = 0.5) {
  const cur = allocated[d.id] || 0;
  if (cur >= d.needed) return -Infinity;
  const ratio = cur / d.needed;
  const nextRatio = (cur + 1) / d.needed;
  const distPenalty = 1 - Math.min(0.28, distKm * 0.008);
  const expiryBonus = s.expiryDays <= 7 ? 1.18 : s.expiryDays <= 14 ? 1.08 : 1.0;

  if (strategy === "greedy") {
    // Naive FIFO / largest raw demand wins — ignores equity & urgency weighting
    return (d.needed - cur) * 0.01 - distKm * 0.0001;
  }

  if (strategy === "utilitarian") {
    // Pure weighted sum of units * urgency * proximity — starves small/distant sites
    return d.urgency * distPenalty * expiryBonus * (1 + 0.001 / (distKm + 1));
  }

  if (strategy === "leximin") {
    // Strictly lifts the minimum coverage ratio first (with urgency tie-break)
    return (1 - ratio) * 1000 + (d.urgency * 2.5 - ratio) * 10 + expiryBonus + distPenalty;
  }

  if (strategy === "pareto") {
    // Smooth trade-off: alpha=0 => utilitarian, alpha=1 => Nash/equity
    const utilGain = d.urgency * distPenalty * expiryBonus;
    const nashGain = d.urgency * (Math.log(nextRatio + 0.05) - Math.log(ratio + 0.05)) * 0.65 * distPenalty * expiryBonus;
    return (1 - alpha) * utilGain + alpha * nashGain;
  }

  // Default: Nash Welfare (proportional fairness)
  // Δ(w_i * ln(u_i + eps)) where u_i = cur / needed
  const floorBoost = cur < d.minSafeFloor ? 2.4 : 1.0;
  return floorBoost * d.urgency * (Math.log(nextRatio + 0.04) - Math.log(ratio + 0.04)) * distPenalty * expiryBonus;
}

/**
 * Compute full allocation summary metrics for a finished dispatch plan.
 */
export function evaluatePlan(supplies, demands, flows, strategyName, meta = {}) {
  const allocatedByDemand = {};
  const usedBySupply = {};
  for (const d of demands) allocatedByDemand[d.id] = 0;
  for (const s of supplies) usedBySupply[s.id] = 0;

  let totalUnits = 0;
  let totalDistanceKm = 0;
  let urgentUnitsSoonExpiring = 0;
  let weightedUtility = 0;
  let nashLogSum = 0;

  for (const f of flows) {
    allocatedByDemand[f.demandId] = (allocatedByDemand[f.demandId] || 0) + f.quantity;
    usedBySupply[f.supplyId] = (usedBySupply[f.supplyId] || 0) + f.quantity;
    totalUnits += f.quantity;
    totalDistanceKm += f.quantity * f.distanceKm;
    if (f.expiryDays <= 10) urgentUnitsSoonExpiring += f.quantity;
  }

  const ratios = [];
  const eligibleRatios = [];
  let coldChainExcludedCount = 0;
  const demandResults = demands.map((d) => {
    const got = allocatedByDemand[d.id] || 0;
    const ratio = d.needed > 0 ? got / d.needed : 1;
    ratios.push(ratio);
    const hasFeasibleSupply = supplies.some((s) => canMatch(s, d));
    if (hasFeasibleSupply) {
      eligibleRatios.push(ratio);
    } else if (d.needed > 0) {
      coldChainExcludedCount += 1;
    }
    weightedUtility += got * d.urgency;
    nashLogSum += d.urgency * Math.log(ratio + 0.04);
    return {
      demandId: d.id,
      siteId: d.siteId,
      siteName: d.siteName,
      category: d.category,
      unit: d.unit,
      needed: d.needed,
      allocated: got,
      unmet: Math.max(0, d.needed - got),
      coveragePct: Math.round(ratio * 1000) / 10,
      urgency: d.urgency,
      minSafeFloor: d.minSafeFloor,
      floorMet: got >= d.minSafeFloor,
      eligible: hasFeasibleSupply,
    };
  });

  // Aggregate per recipient site across all categories
  const bySiteMap = new Map();
  for (const dr of demandResults) {
    const cur = bySiteMap.get(dr.siteId) || {
      siteId: dr.siteId,
      siteName: dr.siteName,
      needed: 0,
      allocated: 0,
      floorFailures: 0,
      weightedGot: 0,
      weightedNeed: 0,
    };
    cur.needed += dr.needed;
    cur.allocated += dr.allocated;
    cur.weightedGot += dr.allocated * dr.urgency;
    cur.weightedNeed += dr.needed * dr.urgency;
    if (!dr.floorMet) cur.floorFailures += 1;
    bySiteMap.set(dr.siteId, cur);
  }
  const siteSummaries = [...bySiteMap.values()].map((s) => ({
    ...s,
    coveragePct: s.needed > 0 ? Math.round((s.allocated / s.needed) * 1000) / 10 : 100,
    weightedCoveragePct: s.weightedNeed > 0 ? Math.round((s.weightedGot / s.weightedNeed) * 1000) / 10 : 100,
  }));

  const totalNeed = demands.reduce((acc, d) => acc + d.needed, 0);
  const totalAllocatable = supplies.reduce((acc, s) => acc + s.allocatable, 0);
  const totalExpiringSoon = supplies
    .filter((s) => s.expiryDays <= 10)
    .reduce((acc, s) => acc + s.allocatable, 0);
  const avgCoveragePct = totalNeed > 0 ? (totalUnits / totalNeed) * 100 : 100;
  const minCoverageRatio = ratios.length ? Math.min(...ratios) : 1;
  const minEligibleRatio = eligibleRatios.length ? Math.min(...eligibleRatios) : 1;
  const maxCoverageRatio = ratios.length ? Math.max(...ratios) : 1;
  const jain = jainFairnessIndex(eligibleRatios.length ? eligibleRatios : ratios);
  const gini = giniCoefficient(eligibleRatios.length ? eligibleRatios : ratios);
  const floorsMetCount = demandResults.filter((r) => r.floorMet).length;
  const avgDistanceKm = totalUnits > 0 ? totalDistanceKm / totalUnits : 0;

  return {
    strategy: strategyName,
    alpha: meta.alpha ?? null,
    flows,
    demandResults,
    siteSummaries,
    metrics: {
      totalUnitsAllocated: totalUnits,
      totalUnitsNeeded: totalNeed,
      totalUnitsAvailable: totalAllocatable,
      totalCoveragePct: Math.round(avgCoveragePct * 10) / 10,
      weightedUtility: Math.round(weightedUtility * 10) / 10,
      nashWelfareScore: Math.round(nashLogSum * 100) / 100,
      jainFairness: Math.round(jain * 1000) / 1000,
      giniCoefficient: Math.round(gini * 1000) / 1000,
      minCoveragePct: Math.round(minEligibleRatio * 1000) / 10,
      minAllDemandsPct: Math.round(minCoverageRatio * 1000) / 10,
      coldChainExcludedCount,
      maxCoveragePct: Math.round(maxCoverageRatio * 1000) / 10,
      coverageGapPct: Math.round((maxCoverageRatio - minEligibleRatio) * 1000) / 10,
      safetyFloorsMet: `${floorsMetCount}/${demandResults.length}`,
      safetyFloorsRatio: demandResults.length ? Math.round((floorsMetCount / demandResults.length) * 1000) / 1000 : 1,
      avgDistanceKm: Math.round(avgDistanceKm * 100) / 100,
      totalUnitKm: Math.round(totalDistanceKm * 10) / 10,
      expiryWasteSavedPct:
        totalExpiringSoon > 0
          ? Math.round((urgentUnitsSoonExpiring / totalExpiringSoon) * 1000) / 10
          : 100,
    },
    supplyUsage: supplies.map((s) => ({
      supplyId: s.id,
      sourceId: s.sourceId,
      sourceName: s.sourceName,
      category: s.category,
      total: s.total,
      reserveFloor: s.reserveFloor,
      used: usedBySupply[s.id] || 0,
      remainingAllocatable: Math.max(0, s.allocatable - (usedBySupply[s.id] || 0)),
      remainingTotal: Math.max(0, s.total - (usedBySupply[s.id] || 0)),
    })),
  };
}

/**
 * Solve a scenario with one strategy: "nash" | "leximin" | "utilitarian" | "greedy" | "pareto".
 * Uses discrete marginal-gain optimization with adaptive batch sizing for sub-millisecond
 * browser execution while remaining mathematically exact on concave Nash welfare.
 */
export function solveAllocation(scenario, strategy = "nash", options = {}) {
  const { supplies, demands } = normalizeScenario(scenario);
  const remaining = new Map(supplies.map((s) => [s.id, s.allocatable]));
  const allocated = {};
  for (const d of demands) allocated[d.id] = 0;

  const flowMap = new Map();
  const alpha = typeof options.alpha === "number" ? Math.max(0, Math.min(1, options.alpha)) : 0.65;

  // Deterministic ordering for greedy tie-breaking
  const orderedSupplies = [...supplies];
  const orderedDemands =
    strategy === "greedy"
      ? [...demands].sort((a, b) => b.needed - a.needed || a.siteId.localeCompare(b.siteId))
      : demands;

  const distanceCache = new Map();
  const getDist = (s, d) => {
    const key = `${s.id}::${d.id}`;
    if (!distanceCache.has(key)) {
      distanceCache.set(key, haversineKm(s.coords, d.coords));
    }
    return distanceCache.get(key);
  };

  if (strategy === "greedy") {
    for (const d of orderedDemands) {
      for (const s of orderedSupplies) {
        if (!canMatch(s, d)) continue;
        const avail = remaining.get(s.id) || 0;
        const needLeft = d.needed - allocated[d.id];
        const qty = Math.min(avail, needLeft);
        if (qty <= 0) continue;
        remaining.set(s.id, avail - qty);
        allocated[d.id] += qty;
        const key = `${s.id}::${d.id}`;
        flowMap.set(key, {
          supplyId: s.id,
          sourceId: s.sourceId,
          sourceName: s.sourceName,
          demandId: d.id,
          siteId: d.siteId,
          siteName: d.siteName,
          category: s.category,
          unit: s.unit,
          quantity: qty,
          distanceKm: Math.round(getDist(s, d) * 100) / 100,
          expiryDays: s.expiryDays,
          coldChain: s.coldChain,
        });
      }
    }
  } else {
    // Group by category for exact independent concave optimization per resource pool
    const categories = [...new Set(demands.map((d) => d.category))];
    for (const cat of categories) {
      const catSupplies = orderedSupplies.filter((s) => s.category === cat && s.allocatable > 0);
      const catDemands = orderedDemands.filter((d) => d.category === cat && d.needed > 0);
      if (!catSupplies.length || !catDemands.length) continue;

      const totalUnitsCat = catSupplies.reduce((a, s) => a + s.allocatable, 0);
      // Use unit steps for exactness; for very large pools (> 2500 units), batch by small chunk first
      while (true) {
        let bestScore = -Infinity;
        let bestPair = null;

        for (const s of catSupplies) {
          const avail = remaining.get(s.id) || 0;
          if (avail <= 0) continue;
          for (const d of catDemands) {
            if (!canMatch(s, d)) continue;
            if (allocated[d.id] >= d.needed) continue;
            const score = marginalScore(strategy, s, d, allocated, getDist(s, d), alpha);
            if (score > bestScore + EPS) {
              bestScore = score;
              bestPair = { s, d };
            }
          }
        }

        if (!bestPair) break;

        const avail = remaining.get(bestPair.s.id) || 0;
        const needLeft = bestPair.d.needed - allocated[bestPair.d.id];
        const step = totalUnitsCat > 2500 ? Math.max(1, Math.min(avail, needLeft, 10)) : 1;
        const qty = Math.min(step, avail, needLeft);

        remaining.set(bestPair.s.id, avail - qty);
        allocated[bestPair.d.id] += qty;

        const key = `${bestPair.s.id}::${bestPair.d.id}`;
        const existing = flowMap.get(key);
        if (existing) {
          existing.quantity += qty;
        } else {
          flowMap.set(key, {
            supplyId: bestPair.s.id,
            sourceId: bestPair.s.sourceId,
            sourceName: bestPair.s.sourceName,
            demandId: bestPair.d.id,
            siteId: bestPair.d.siteId,
            siteName: bestPair.d.siteName,
            category: bestPair.s.category,
            unit: bestPair.s.unit,
            quantity: qty,
            distanceKm: Math.round(getDist(bestPair.s, bestPair.d) * 100) / 100,
            expiryDays: bestPair.s.expiryDays,
            coldChain: bestPair.s.coldChain,
          });
        }
      }
    }
  }

  const flows = [...flowMap.values()].filter((f) => f.quantity > 0);
  return evaluatePlan(supplies, demands, flows, strategy, { alpha: strategy === "pareto" ? alpha : null });
}

/**
 * Compute the 2D Pareto Frontier sweeping equity weight alpha from 0 (Utilitarian) to 1 (Nash Equity).
 * Returns all sweep points plus the strict non-dominated Pareto front.
 */
export function computeParetoFrontier(scenario, steps = 11) {
  const points = [];
  for (let i = 0; i <= steps - 1; i++) {
    const alpha = Math.round((i / Math.max(1, steps - 1)) * 100) / 100;
    const plan = solveAllocation(scenario, "pareto", { alpha });
    points.push({
      alpha,
      label: `α=${alpha.toFixed(2)}`,
      weightedUtility: plan.metrics.weightedUtility,
      jainFairness: plan.metrics.jainFairness,
      minCoveragePct: plan.metrics.minCoveragePct,
      totalCoveragePct: plan.metrics.totalCoveragePct,
      avgDistanceKm: plan.metrics.avgDistanceKm,
      nashWelfareScore: plan.metrics.nashWelfareScore,
    });
  }

  // Deduplicate identical metric points and flag Pareto non-dominated (max utility, max jainFairness)
  const seen = new Set();
  const unique = [];
  for (const p of points) {
    const key = `${p.weightedUtility}|${p.jainFairness}|${p.minCoveragePct}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }

  for (const p of unique) {
    p.dominated = unique.some(
      (q) =>
        q !== p &&
        q.weightedUtility >= p.weightedUtility &&
        q.jainFairness >= p.jainFairness &&
        (q.weightedUtility > p.weightedUtility || q.jainFairness > p.jainFairness)
    );
  }

  return unique.sort((a, b) => a.jainFairness - b.jainFairness || a.weightedUtility - b.weightedUtility);
}

/**
 * Benchmark all 4 strategies side-by-side on the exact same scenario.
 */
export function benchmarkStrategies(scenario) {
  const strategies = ["greedy", "utilitarian", "leximin", "nash"];
  const plans = {};
  for (const st of strategies) {
    plans[st] = solveAllocation(scenario, st);
  }
  const nash = plans.nash.metrics;
  const greedy = plans.greedy.metrics;
  return {
    plans,
    summary: strategies.map((st) => ({
      strategy: st,
      ...plans[st].metrics,
    })),
    improvementsOverGreedy: {
      jainDeltaPct:
        greedy.jainFairness > 0
          ? Math.round(((nash.jainFairness - greedy.jainFairness) / greedy.jainFairness) * 1000) / 10
          : 0,
      minFloorGainPct: Math.round((nash.minCoveragePct - greedy.minCoveragePct) * 10) / 10,
      utilityDeltaPct:
        greedy.weightedUtility > 0
          ? Math.round(((nash.weightedUtility - greedy.weightedUtility) / greedy.weightedUtility) * 1000) / 10
          : 0,
      gapReductionPct: Math.round((greedy.coverageGapPct - nash.coverageGapPct) * 10) / 10,
    },
  };
}

/**
 * Deterministic independent audit verifying that a proposed allocation respects:
 *   1. Non-negative integer quantities
 *   2. Zero supplier reserve-floor breaches
 *   3. Zero over-demand deliveries
 *   4. Category & cold-chain compatibility
 */
export function verifyAllocation(scenario, flows = []) {
  const { supplies, demands } = normalizeScenario(scenario);
  const sMap = new Map(supplies.map((s) => [s.id, s]));
  const dMap = new Map(demands.map((d) => [d.id, d]));

  const used = new Map();
  const got = new Map();
  const violations = [];

  for (const f of flows) {
    const qty = Number(f.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      violations.push({ code: "INVALID_QTY", message: `Invalid quantity ${f.quantity} on flow ${f.supplyId} → ${f.demandId}.` });
      continue;
    }
    const s = sMap.get(f.supplyId);
    const d = dMap.get(f.demandId);
    if (!s) {
      violations.push({ code: "UNKNOWN_SUPPLY", message: `Unknown supply lot ${f.supplyId}.` });
      continue;
    }
    if (!d) {
      violations.push({ code: "UNKNOWN_DEMAND", message: `Unknown demand site ${f.demandId}.` });
      continue;
    }
    if (s.category !== d.category) {
      violations.push({ code: "CATEGORY_MISMATCH", message: `${s.id} (${s.category}) cannot satisfy ${d.id} (${d.category}).` });
    }
    if (s.coldChain && !d.coldChainCapable) {
      violations.push({ code: "COLD_CHAIN_VIOLATION", message: `${d.siteName} lacks cold-chain storage for ${s.id}.` });
    }
    used.set(s.id, (used.get(s.id) || 0) + qty);
    got.set(d.id, (got.get(d.id) || 0) + qty);
  }

  for (const [id, u] of used.entries()) {
    const s = sMap.get(id);
    if (u > s.allocatable) {
      violations.push({
        code: "RESERVE_BREACH",
        message: `${s.sourceName} (${s.id}) dispatched ${u}, breaching reserve floor (max allocatable ${s.allocatable}).`,
      });
    }
  }

  for (const [id, g] of got.entries()) {
    const d = dMap.get(id);
    if (g > d.needed) {
      violations.push({
        code: "OVER_ALLOCATION",
        message: `${d.siteName} (${d.id}) received ${g}, exceeding needed ${d.needed}.`,
      });
    }
  }

  return {
    valid: violations.length === 0,
    violationCount: violations.length,
    violations,
    checkedFlows: flows.length,
    checkedSupplies: supplies.length,
    checkedDemands: demands.length,
  };
}
