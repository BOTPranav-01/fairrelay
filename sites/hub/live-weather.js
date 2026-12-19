/**
 * FairRelay Hub — live-weather.js
 * Fetches real live weather conditions from Open-Meteo (CORS-enabled, zero API key)
 * using ONLY a coarsened 0.1-degree privacy cell so exact user/facility GPS never leaves the browser.
 */
import { coarsenGeoCell } from "./vendor/fair-alloc/index.js";

export async function fetchCoarseHazardConditions(lat, lng) {
  const cell = coarsenGeoCell(lat, lng, 0.1);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${cell.lat}&longitude=${cell.lng}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal, credentials: "omit" });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const tempC = Number(json?.current?.temperature_2m);
    const humidity = Number(json?.current?.relative_humidity_2m);
    const windKmh = Number(json?.current?.wind_speed_10m);

    const hazardBoost = {};
    let level = "NORMAL";
    let note = "Mild ambient conditions; baseline demand weights active.";
    if (tempC >= 32) {
      hazardBoost.water = 1.25;
      hazardBoost.cooling_kits = 1.3;
      level = "HEAT ALERT";
      note = `Live ${tempC.toFixed(1)}°C heat trigger — +25% water & +30% cooling demand boost.`;
    } else if (tempC <= 4) {
      hazardBoost.blankets = 1.25;
      hazardBoost.meals = 1.15;
      level = "FREEZE ALERT";
      note = `Live ${tempC.toFixed(1)}°C cold trigger — +25% thermal blankets & +15% warm meals.`;
    } else if (windKmh >= 40) {
      hazardBoost.battery_packs = 1.2;
      level = "WIND ADVISORY";
      note = `Live ${windKmh.toFixed(0)} km/h wind — +20% backup power demand.`;
    }

    return {
      live: true,
      cellId: cell.cellId,
      coords: { lat: cell.lat, lng: cell.lng },
      tempC: Number.isFinite(tempC) ? Math.round(tempC * 10) / 10 : null,
      humidity: Number.isFinite(humidity) ? Math.round(humidity) : null,
      windKmh: Number.isFinite(windKmh) ? Math.round(windKmh) : null,
      level,
      note,
      hazardBoost,
      source: "Open-Meteo Live API (0.1° coarsened cell)",
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return {
      live: false,
      cellId: cell.cellId,
      coords: { lat: cell.lat, lng: cell.lng },
      tempC: null,
      humidity: null,
      windKmh: null,
      level: "OFFLINE",
      note: "Using baseline demand weights (live Open-Meteo unreachable in this network).",
      hazardBoost: {},
      source: "Baseline Fallback",
      fetchedAt: new Date().toISOString(),
    };
  }
}
