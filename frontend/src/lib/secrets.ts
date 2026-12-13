// The worker's secret for anonymous reports. It is made in this browser when they pay and never leaves it:
// the backend and SLBFE only see `commitment`, from which the secret cannot be worked out.
// Must match contracts/midnight: innerOf() and escrowIdOf(). test/secrets.test.ts checks that.
const enc = new TextEncoder();
const KEY = "jobsafe.secrets";

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const sha256 = async (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", all));
};
const pad32 = (s: string) => {
  const b = new Uint8Array(32);
  b.set(enc.encode(s));
  return b;
};

export const agencyIdOf = (licenceNo: string) => sha256(enc.encode(`jobsafe:${licenceNo}`));
export const escrowIdOf = (escrowId: string) => sha256(enc.encode(`jobsafe:escrow:${escrowId}`));
export const innerOf = async (secret: Uint8Array, escrowId: string) => sha256(pad32("jobsafe:inner"), secret, await escrowIdOf(escrowId));

const all = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
export const secretFor = (escrowId: string) => {
  const hex = all()[escrowId];
  return hex ? fromHex(hex) : null;
};

/** New escrow id + secret (saved before paying, so a crash after paying cannot lose it). */
export async function newEscrowSecret() {
  const escrowId = `ESC-${toHex(crypto.getRandomValues(new Uint8Array(4))).toUpperCase()}`;
  const secret = crypto.getRandomValues(new Uint8Array(32));
  localStorage.setItem(KEY, JSON.stringify({ ...all(), [escrowId]: toHex(secret) }));
  return { escrowId, commitment: toHex(await innerOf(secret, escrowId)) };
}
