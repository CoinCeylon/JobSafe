import {
  createCircuitContext,
  createConstructorContext,
  sampleContractAddress,
  type ChargedState,
  type StateValue,
} from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, pureCircuits, type Ledger } from "../src/managed/complaints/contract/index.js";
import { witnesses, type ComplaintsPrivateState } from "../src/witnesses.js";

const COIN_PK = "0".repeat(64);
type Impure = "register" | "addAgency" | "fileComplaint";

/** Runs the compiled contract locally (no proofs, no network). */
export class ComplaintsSimulator {
  readonly contract = new Contract<ComplaintsPrivateState>(witnesses);
  readonly address = sampleContractAddress();
  private state!: StateValue | ChargedState;

  static async deploy(adminSecret: Uint8Array) {
    const sim = new ComplaintsSimulator();
    const r = await sim.contract.initialState(
      createConstructorContext<ComplaintsPrivateState>({}, COIN_PK),
      pureCircuits.adminKeyOf(adminSecret),
    );
    sim.state = r.currentContractState.data;
    return sim;
  }

  ledger(): Ledger {
    return ledger(this.state as StateValue);
  }

  async call(circuit: Impure, privateState: ComplaintsPrivateState, ...args: Uint8Array[]) {
    const ctx = createCircuitContext<ComplaintsPrivateState>({
      circuitId: circuit,
      contractAddress: this.address,
      coinPublicKeyOrZswapState: COIN_PK,
      contractState: this.state,
      privateState,
    });
    const fn = this.contract.impureCircuits[circuit] as (c: typeof ctx, ...a: Uint8Array[]) => Promise<{ context: typeof ctx }>;
    const res = await fn(ctx, ...args);
    this.state = res.context.callContext.currentQueryContext.state;
    return res;
  }
}
