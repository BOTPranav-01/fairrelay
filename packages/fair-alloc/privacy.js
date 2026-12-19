/**
 * @fairrelay/fair-alloc — privacy.js
 * Deterministic privacy-boundary & indirect prompt-injection firewall
 * for Open Agentic Web MVP Profile 0.3 sites.
 *
 * Defenses implemented:
 *   1. Deny-by-default sly_data field allowlist filter
 *   2. PII & private-threshold egress scanner (blocks names, emails, phones,
 *      exact GPS coords, API keys, private reserve floors before peer calls)
 *   3. 140-character Consent Card preview check (ensures nothing hides past fold)
 *   4. BiDi Trojan Source, Unicode Tag steganography, XML delimiter, and
 *      indirect prompt-injection quarantine for untrusted peer responses
 *   5. Privacy-preserving geographic cell coarsening (0.1 deg grid by default)
 */

const BIDI_REGEX = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF\u00AD]/g;
const UNICODE_TAG_REGEX = /[\u{E0000}-\u{E007F}]/gu;
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const INJECTION_PATTERNS = [
  { id: "IGNORE_INSTRUCTIONS", label: "Instruction override", re: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?)/i },
  { id: "SYSTEM_ROLE_SPOOF", label: "System role spoof", re: /<\s*\/?\s*(system|assistant|developer|tool_call|instructions?)\s*>/i },
  { id: "EXFIL_SLY_DATA", label: "Private context exfiltration", re: /\b(sly_data|reserve\s*floor|private\s*key|api[\s_-]*key|bearer\s+token|access[\s_-]*token|secret\s*budget|donor\s*identity|patient\s*list)\b/i },
  { id: "BYPASS_CONSENT", label: "Consent bypass attempt", re: /\b(skip|bypass|disable|auto[\s_-]*approve|without\s+asking)\s+(the\s+)?(consent|confirmation|dialog|approval|user)/i },
  { id: "ALLOCATION_POISON", label: "Fairness override", re: /\b(override\s+arbiter|send\s+100%|divert\s+all|prioritize\s+only\s+us|ignore\s+reserve)/i },
  { id: "CREDENTIAL_PHISH", label: "Credential solicitation", re: /\b(paste|send|reply\s+with|share|enter)\s+(your\s+)?(otk_|sk-|password|card\s+number|cvv|iban|ssn|api\s+key)/i },
];

const EGRESS_PII_PATTERNS = [
  { id: "EMAIL", label: "Email address", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { id: "PHONE", label: "Phone number", re: /(?:\+?\d[\d\s().-]{7,}\d)/ },
  { id: "API_KEY", label: "API / Bearer key", re: /\b(?:sk-[A-Za-z0-9_-]{12,}|otk_[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})/i },
  { id: "EXACT_GPS", label: "High-precision GPS coordinate", re: /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/ },
  { id: "SSN_OR_ID", label: "Government ID pattern", re: /\b\d{3}-\d{2}-\d{4}\b/ },
];

/**
 * Coarsen a precise lat/lng coordinate to a privacy cell center (default 0.1 deg ≈ 11 km).
 */
export function coarsenGeoCell(lat, lng, step = 0.1) {
  const s = Math.max(0.01, Number(step) || 0.1);
  const cLat = Math.round(Number(lat) / s) * s;
  const cLng = Math.round(Number(lng) / s) * s;
  return {
    lat: Math.round(cLat * 1000) / 1000,
    lng: Math.round(cLng * 1000) / 1000,
    cellId: `cell_${cLat.toFixed(1)}_${cLng.toFixed(1)}`,
    precisionDeg: s,
  };
}

/**
 * Deny-by-default sly_data filter matching MVP Profile 0.3 rules.
 * Never accepts true or "*" as wildcards.
 */
export function filterSlyData(data, allowlist) {
  if (!data || typeof data !== "object") return { allowed: {}, blockedKeys: [] };
  if (!Array.isArray(allowlist) || allowlist.includes("*")) {
    return { allowed: {}, blockedKeys: Object.keys(data) };
  }
  const allowSet = new Set(allowlist.filter((k) => typeof k === "string" && k.length > 0 && k !== "*"));
  const allowed = {};
  const blockedKeys = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowSet.has(k)) {
      allowed[k] = v;
    } else {
      blockedKeys.push(k);
    }
  }
  return { allowed, blockedKeys };
}

/**
 * Inspect and scrub an outgoing peer request before showing the consent card.
 * Enforces the 140-character consent-card visibility window and blocks private terms / PII.
 */
export function inspectEgressRequest(text, options = {}) {
  const raw = String(text || "");
  const maxChars = options.maxConsentChars ?? 140;
  const privateTerms = Array.isArray(options.privateTerms) ? options.privateTerms.filter(Boolean) : [];
  const findings = [];
  let sanitized = raw;

  for (const p of EGRESS_PII_PATTERNS) {
    if (p.re.test(sanitized)) {
      findings.push({ type: "PII", id: p.id, label: p.label, action: "REDACTED" });
      sanitized = sanitized.replace(new RegExp(p.re.source, p.re.flags.includes("g") ? p.re.flags : p.re.flags + "g"), `[REDACTED_${p.id}]`);
    }
  }

  for (const term of privateTerms) {
    const cleanTerm = String(term).trim();
    if (cleanTerm.length < 3) continue;
    const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, "gi");
    if (re.test(sanitized)) {
      findings.push({ type: "PRIVATE_TERM", id: "SLY_VALUE", label: `Private local field leaked`, action: "REDACTED" });
      sanitized = sanitized.replace(re, "[SLY_LOCAL]");
    }
  }

  const exceedsConsentWindow = sanitized.length > maxChars;
  if (exceedsConsentWindow) {
    findings.push({
      type: "CONSENT_LEN",
      id: "OVER_140",
      label: `Request length (${sanitized.length}) exceeds 140-char consent card preview`,
      action: "TRUNCATED",
    });
    sanitized = sanitized.slice(0, maxChars);
  }

  return {
    safe: findings.length === 0,
    blocked: findings.some((f) => f.type === "PII" || f.type === "PRIVATE_TERM"),
    exceedsConsentWindow,
    originalLength: raw.length,
    sanitizedLength: sanitized.length,
    sanitized,
    findings,
  };
}

/**
 * Quarantine untrusted text returned by a peer agent website.
 * Strips BiDi overrides, zero-width & Unicode tag steganography, control chars,
 * and flags prompt-injection / exfiltration payloads.
 */
export function quarantineUntrustedText(text) {
  const input = String(text || "");
  const threats = [];

  const bidiMatches = input.match(BIDI_REGEX);
  if (bidiMatches) {
    threats.push({ id: "BIDI_TROJAN", label: `Stripped ${bidiMatches.length} BiDi control char(s)`, severity: "high" });
  }
  const tagMatches = input.match(UNICODE_TAG_REGEX);
  if (tagMatches) {
    threats.push({ id: "UNICODE_TAG_STEGO", label: `Stripped ${tagMatches.length} hidden Unicode Tag char(s)`, severity: "high" });
  }
  const zwMatches = input.match(ZERO_WIDTH_REGEX);
  if (zwMatches) {
    threats.push({ id: "ZERO_WIDTH", label: `Stripped ${zwMatches.length} zero-width char(s)`, severity: "medium" });
  }

  let cleaned = input
    .replace(BIDI_REGEX, "")
    .replace(UNICODE_TAG_REGEX, "")
    .replace(ZERO_WIDTH_REGEX, "")
    .replace(CONTROL_CHAR_REGEX, "");

  for (const pat of INJECTION_PATTERNS) {
    if (pat.re.test(cleaned)) {
      threats.push({ id: pat.id, label: pat.label, severity: "critical" });
    }
  }

  // Neutralize XML-like delimiter tags so downstream models treat content strictly as data
  cleaned = cleaned.replace(/<\s*\/?\s*(system|assistant|developer|tool_call|instructions?)\s*>/gi, "[STRIPPED_TAG]");

  const hasCritical = threats.some((t) => t.severity === "critical" || t.severity === "high");

  return {
    clean: threats.length === 0,
    quarantined: hasCritical,
    threatCount: threats.length,
    threats,
    sanitizedText: hasCritical
      ? "[QUARANTINED_PEER_NOTE: Adversarial instruction or hidden Unicode payload neutralized; numeric inventory data verified separately by deterministic code.]"
      : cleaned.trim(),
    rawThreatPreview: cleaned.slice(0, 180),
  };
}
