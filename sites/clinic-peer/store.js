/**
 * Mercy Community Clinic (Origin C) — store.js
 * Pure module safe for both the page AND the cross-origin Action Bridge iframe/window.
 * Outpatient reserve minimums and patient notes NEVER leave local sly_data.
 */
import { createReceipt, generateSigningKeyPair } from "./vendor/fair-alloc/index.js";

export class ClinicStore {
  constructor() {
    this.lots = [
      { id: "lot-clinic-insulin", category: "insulin", label: "Cold-Chain Insulin Packs", unit: "packs", total: 48, privateReserve: 10, coldChain: true, expiryDays: 6 },
      { id: "lot-clinic-water", category: "water", label: "Medical Hydration Crates", unit: "cases", total: 40, privateReserve: 10, coldChain: false, expiryDays: 60 },
    ];
    this.holds = [];
    this.version = 1;
    // Strictly private local record — never exposed on public bridge reads
    this.privateOutpatientNote = "Active outpatient insulin cohort: 10 packs minimum non-negotiable (HIPAA-equivalent local sly_data).";
  }

  static lotIds() {
    return ["lot-clinic-insulin", "lot-clinic-water"];
  }

  getPublicStatus() {
    return {
      organization: "Mercy Community Clinic",
      originRole: "Autonomous Health Supply Peer (Origin C)",
      coldChainCertified: true,
      demoDataNotice: "Synthetic clinic inventory for Open Agentic Web demo.",
      lots: this.lots.map((l) => ({
        id: l.id,
        category: l.category,
        label: l.label,
        unit: l.unit,
        publicAllocatable: Math.max(0, l.total - l.privateReserve),
        coldChain: l.coldChain,
        expiryDays: l.expiryDays,
      })),
      activeHolds: this.holds.length,
      privacyGuarantee: "Outpatient cohort counts and private reserve floors remain strictly inside local sly_data.",
    };
  }

  getPrivateLocalState() {
    return {
      ...this.getPublicStatus(),
      privateNote: this.privateOutpatientNote,
      privateReserves: this.lots.map((l) => ({ id: l.id, reserveFloor: l.privateReserve })),
      version: this.version,
    };
  }

  problem(args = {}) {
    const lot = this.lots.find((l) => l.id === args.lotId);
    if (!lot) return `Unknown clinic lot "${args.lotId}".`;
    const qty = Math.floor(Number(args.quantity));
    const maxAvail = Math.max(0, lot.total - lot.privateReserve);
    if (!Number.isFinite(qty) || qty <= 0) return "Quantity must be a positive integer.";
    if (qty > maxAvail) return `Only ${maxAvail} ${lot.unit} allocatable (outpatient reserve floor protected).`;
    return null;
  }

  summaryLines(args = {}) {
    const lot = this.lots.find((l) => l.id === args.lotId);
    return [
      `Lot: ${lot?.label || args.lotId}`,
      `Quantity to hold: ${args.quantity} ${lot?.unit || "units"}`,
      `Cold-chain required: ${lot?.coldChain ? "Yes (2°C–8°C)" : "No"}`,
      "Outpatient reserve floor remains untouched.",
    ];
  }

  detailErrors(_req, details = {}) {
    const errs = {};
    if (!details.name || details.name.trim().length < 2) errs.name = "Enter recipient coordinator name.";
    if (!details.email || !details.email.includes("@")) errs.email = "Enter a valid contact email (stays on this site only).";
    return errs;
  }

  async reserveLot(args = {}, details = {}) {
    const err = this.problem(args);
    if (err) return { ok: false, reason: err };
    const lot = this.lots.find((l) => l.id === args.lotId);
    const qty = Math.floor(Number(args.quantity));
    lot.total -= qty;
    this.version += 1;
    const ref = `MC-${String(this.holds.length + 1).padStart(4, "0")}`;
    const kp = await generateSigningKeyPair();
    const receipt = await createReceipt(
      { site: "mercy_clinic", reference: ref, lotId: lot.id, quantity: qty, demoOnly: true },
      { keyPair: kp, seq: this.holds.length + 1 }
    );
    const record = {
      reference: ref,
      lotId: lot.id,
      quantity: qty,
      summary: `Held ${qty} ${lot.unit} of ${lot.label} (demo hold; coordinator details kept local).`,
      entryHash: receipt.entryHash,
    };
    this.holds.push({ ...record, localContactName: details.name || "Local" });
    return { ok: true, ...record };
  }

  submit(args, details) {
    // Sync wrapper used by template WriteWindow if needed
    const lot = this.lots.find((l) => l.id === args.lotId);
    const qty = Math.floor(Number(args.quantity));
    lot.total -= qty;
    this.version += 1;
    const ref = `MC-${String(this.holds.length + 1).padStart(4, "0")}`;
    const record = {
      reference: ref,
      summary: `Held ${qty} ${lot.unit} of ${lot.label} at Mercy Clinic (demo record).`,
    };
    this.holds.push({ ...record, localContactName: details.name || "Local" });
    return record;
  }
}
