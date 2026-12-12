import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type Witnesses<PS> = {
  workerSecret(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  escrowId(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  adminSecret(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  membershipPath(context: __compactRuntime.WitnessContext<Ledger, PS>,
                 commitment_0: Uint8Array): [PS, { leaf: Uint8Array,
                                                   path: { sibling: { field: bigint
                                                                    },
                                                           goes_left: boolean
                                                         }[]
                                                 }];
}

export type ImpureCircuits<PS> = {
  register(context: __compactRuntime.CircuitContext<PS>,
           inner_0: Uint8Array,
           agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addAgency(context: __compactRuntime.CircuitContext<PS>, agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  fileComplaint(context: __compactRuntime.CircuitContext<PS>,
                agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  register(context: __compactRuntime.CircuitContext<PS>,
           inner_0: Uint8Array,
           agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addAgency(context: __compactRuntime.CircuitContext<PS>, agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  fileComplaint(context: __compactRuntime.CircuitContext<PS>,
                agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
  adminKeyOf(secret_0: Uint8Array): Uint8Array;
  innerOf(sk_0: Uint8Array, eid_0: Uint8Array): Uint8Array;
  commitmentOf(inner_0: Uint8Array, agencyId_0: Uint8Array): Uint8Array;
  nullifierOf(sk_0: Uint8Array, agencyId_0: Uint8Array): Uint8Array;
}

export type Circuits<PS> = {
  adminKeyOf(context: __compactRuntime.CircuitContext<PS>, secret_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  innerOf(context: __compactRuntime.CircuitContext<PS>,
          sk_0: Uint8Array,
          eid_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  commitmentOf(context: __compactRuntime.CircuitContext<PS>,
               inner_0: Uint8Array,
               agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  nullifierOf(context: __compactRuntime.CircuitContext<PS>,
              sk_0: Uint8Array,
              agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  register(context: __compactRuntime.CircuitContext<PS>,
           inner_0: Uint8Array,
           agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addAgency(context: __compactRuntime.CircuitContext<PS>, agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  fileComplaint(context: __compactRuntime.CircuitContext<PS>,
                agencyId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  participants: {
    isFull(): boolean;
    checkRoot(rt_0: { field: bigint }): boolean;
    root(): __compactRuntime.MerkleTreeDigest;
    firstFree(): bigint;
    pathForLeaf(index_0: bigint, leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array>;
    findPathForLeaf(leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array> | undefined;
    history(): Iterator<__compactRuntime.MerkleTreeDigest>
  };
  used: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  complaints: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  readonly admin: Uint8Array;
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>,
               adminKey_0: Uint8Array): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
