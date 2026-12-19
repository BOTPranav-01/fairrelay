/**
 * @fairrelay/fair-alloc — receipt.js
 * Cryptographic Web Crypto SHA-256 hash-chained & ECDSA P-256 signed receipts
 * for verifiable, tamper-evident Open Agentic Web dispatch records.
 *
 * Works natively in modern browsers AND Node.js 22+ with zero dependencies.
 */

const GENESIS_HASH = "0".repeat(64);

/**
 * Deterministic canonical JSON stringification (sorted keys, no whitespace variance).
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",") + "}";
}

function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Compute lowercase hex SHA-256 digest of a UTF-8 string.
 */
export async function sha256Hex(text) {
  const encoded = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Generate an ephemeral ECDSA P-256 key pair for signing receipts locally in the tab.
 */
export async function generateSigningKeyPair() {
  return globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
}

/**
 * Export a CryptoKey public key to JWK for embedding inside a verifiable receipt.
 */
export async function exportPublicKeyJwk(publicKey) {
  return globalThis.crypto.subtle.exportKey("jwk", publicKey);
}

/**
 * Create and optionally ECDSA-sign a hash-chained allocation receipt entry.
 */
export async function createReceipt(payload, options = {}) {
  const prevHash = options.prevHash || GENESIS_HASH;
  const seq = options.seq ?? 1;
  const timestamp = options.timestamp || new Date().toISOString();

  const body = {
    schema: "fairrelay-receipt/v1",
    seq,
    timestamp,
    prevHash,
    payload,
  };
  const bodyCanonical = canonicalJson(body);
  const entryHash = await sha256Hex(bodyCanonical);

  const receipt = {
    ...body,
    entryHash,
    signature: null,
    publicKeyJwk: null,
    algorithm: null,
  };

  if (options.keyPair?.privateKey && options.keyPair?.publicKey) {
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      options.keyPair.privateKey,
      new TextEncoder().encode(entryHash)
    );
    receipt.algorithm = "ECDSA-P256-SHA256";
    receipt.signature = bytesToBase64(new Uint8Array(sigBuf));
    receipt.publicKeyJwk = await exportPublicKeyJwk(options.keyPair.publicKey);
  }

  return receipt;
}

/**
 * Verify a single receipt's SHA-256 hash integrity and optional ECDSA P-256 signature.
 */
export async function verifyReceipt(receipt, expectedPrevHash = null) {
  if (!receipt || typeof receipt !== "object") {
    return { valid: false, reason: "Receipt object missing." };
  }
  if (expectedPrevHash !== null && receipt.prevHash !== expectedPrevHash) {
    return { valid: false, reason: `Chain broken: expected prevHash ${expectedPrevHash.slice(0, 10)}…, got ${String(receipt.prevHash).slice(0, 10)}….` };
  }
  const body = {
    schema: receipt.schema,
    seq: receipt.seq,
    timestamp: receipt.timestamp,
    prevHash: receipt.prevHash,
    payload: receipt.payload,
  };
  const recomputed = await sha256Hex(canonicalJson(body));
  if (recomputed !== receipt.entryHash) {
    return {
      valid: false,
      reason: `SHA-256 mismatch (tampering detected): expected ${recomputed.slice(0, 12)}…, stored ${String(receipt.entryHash).slice(0, 12)}….`,
      recomputedHash: recomputed,
    };
  }
  if (receipt.signature && receipt.publicKeyJwk) {
    try {
      const pubKey = await globalThis.crypto.subtle.importKey(
        "jwk",
        receipt.publicKeyJwk,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const ok = await globalThis.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        base64ToBytes(receipt.signature),
        new TextEncoder().encode(receipt.entryHash)
      );
      if (!ok) {
        return { valid: false, reason: "ECDSA P-256 signature verification failed." };
      }
    } catch (err) {
      return { valid: false, reason: `Signature check error: ${err.message}` };
    }
  }
  return { valid: true, reason: "Hash chain and ECDSA P-256 signature verified.", entryHash: recomputed };
}

/**
 * Verify an entire ordered chain of receipts from genesis.
 */
export async function verifyReceiptChain(chain) {
  if (!Array.isArray(chain) || chain.length === 0) {
    return { valid: true, verifiedCount: 0, failures: [] };
  }
  let expectedPrev = GENESIS_HASH;
  const failures = [];
  for (let i = 0; i < chain.length; i++) {
    const res = await verifyReceipt(chain[i], expectedPrev);
    if (!res.valid) {
      failures.push({ index: i, seq: chain[i]?.seq, reason: res.reason });
    }
    expectedPrev = chain[i]?.entryHash || "";
  }
  return {
    valid: failures.length === 0,
    verifiedCount: chain.length - failures.length,
    totalCount: chain.length,
    failures,
  };
}
