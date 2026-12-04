const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(256);
  table.fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/**
 * Strips `data:image/...;base64,` prefixes from data URIs.
 */
export function stripDataUrlPrefix(dataUri: string): string {
  return dataUri.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
}

/**
 * Decodes a base64 string into a Uint8Array without relying on Node `Buffer`.
 */
export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/[\r\n\s]/g, "");
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }
  let padding = 0;
  if (cleaned.endsWith("==")) {
    padding = 2;
  } else if (cleaned.endsWith("=")) {
    padding = 1;
  }
  const outputLength = Math.max(
    0,
    Math.floor((cleaned.length * 3) / 4) - padding,
  );
  const out = new Uint8Array(outputLength);
  let outIndex = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = BASE64_LOOKUP[cleaned.charCodeAt(i)] ?? -1;
    const c1 = BASE64_LOOKUP[cleaned.charCodeAt(i + 1)] ?? -1;
    const ch2 = cleaned[i + 2] ?? "=";
    const ch3 = cleaned[i + 3] ?? "=";
    const c2 = ch2 === "=" ? 0 : (BASE64_LOOKUP[ch2.charCodeAt(0)] ?? -1);
    const c3 = ch3 === "=" ? 0 : (BASE64_LOOKUP[ch3.charCodeAt(0)] ?? -1);

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error("Invalid base64 input");
    }

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIndex < outputLength) out[outIndex++] = (triple >>> 16) & 0xff;
    if (ch2 !== "=" && outIndex < outputLength) {
      out[outIndex++] = (triple >>> 8) & 0xff;
    }
    if (ch3 !== "=" && outIndex < outputLength) {
      out[outIndex++] = triple & 0xff;
    }
  }

  return out;
}

/**
 * Encodes a Uint8Array into a base64 string without relying on Node `Buffer`.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) {
    return "";
  }
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? (bytes[i + 1] ?? 0) : 0;
    const b2 = hasB2 ? (bytes[i + 2] ?? 0) : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_ALPHABET[(triple >>> 18) & 0x3f] ?? "",
      BASE64_ALPHABET[(triple >>> 12) & 0x3f] ?? "",
      hasB1 ? (BASE64_ALPHABET[(triple >>> 6) & 0x3f] ?? "") : "=",
      hasB2 ? (BASE64_ALPHABET[triple & 0x3f] ?? "") : "=",
    );
  }
  return parts.join("");
}
