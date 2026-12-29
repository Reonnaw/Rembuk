export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Crockford base32: no I, L, O or U, so a reference survives being read aloud or retyped.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** For example RMB-7K2M9-QX4TB. */
export function certificateReference(bytes = crypto.getRandomValues(new Uint8Array(10))) {
  const code = Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
  return `RMB-${code.slice(0, 5)}-${code.slice(5, 10)}`;
}
