import { createHash, randomBytes } from "node:crypto";

// Public 32-byte ids, computed the same way in backend, browser and tests (plan Phase 3).
const sha256 = (s: string) => new Uint8Array(createHash("sha256").update(s, "utf8").digest());

/** agencyId = sha256("jobsafe:" + licenceNo) */
export const agencyIdOf = (licenceNo: string) => sha256(`jobsafe:${licenceNo}`);

/** escrowId = sha256("jobsafe:escrow:" + escrowId) */
export const escrowIdOf = (escrowId: string) => sha256(`jobsafe:escrow:${escrowId}`);

export const newSecret = () => new Uint8Array(randomBytes(32));

export const toHex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const fromHex = (h: string) => new Uint8Array(Buffer.from(h, "hex"));
