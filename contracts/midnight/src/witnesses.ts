import type { WitnessContext } from "@midnight-ntwrk/compact-runtime";
import type { Ledger, Witnesses } from "./managed/complaints/contract/index.js";

/**
 * Private state kept in the user's browser (Midnight private state provider).
 * - Worker: their secret and the escrow they paid into.
 * - SLBFE: the admin secret.
 * Never sent to the backend or the chain.
 */
export type ComplaintsPrivateState = {
  workerSecret?: Uint8Array;
  escrowId?: Uint8Array;
  adminSecret?: Uint8Array;
};

const DEPTH = 16;
const need = (v: Uint8Array | undefined, what: string) => {
  if (!v) throw new Error(`${what} is not in private state`);
  return v;
};

type Ctx = WitnessContext<Ledger, ComplaintsPrivateState>;

export const witnesses: Witnesses<ComplaintsPrivateState> = {
  workerSecret: ({ privateState }: Ctx) => [privateState, need(privateState.workerSecret, "workerSecret")],
  escrowId: ({ privateState }: Ctx) => [privateState, need(privateState.escrowId, "escrowId")],
  adminSecret: ({ privateState }: Ctx) => [privateState, need(privateState.adminSecret, "adminSecret")],
  // Path from the public tree. If the commitment was never registered we return a
  // path of zeros, so the circuit fails with "not a participant".
  membershipPath: ({ privateState, ledger }: Ctx, commitment: Uint8Array) => [
    privateState,
    ledger.participants.findPathForLeaf(commitment) ?? {
      leaf: commitment,
      path: Array.from({ length: DEPTH }, () => ({ sibling: { field: 0n }, goes_left: false })),
    },
  ],
};
