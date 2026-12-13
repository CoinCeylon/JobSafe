// The web app tells the server "I sent this transaction". The server believes it only for a transaction
// it built itself, for exactly that record and that step.
import { resolveTxHash } from "@meshsdk/core-cst";
import type { Deps } from "./deps.js";

const built = new WeakMap<Deps, Map<string, string>>();

export function prepared(deps: Deps, unsignedTx: string, what: string) {
  const map = built.get(deps) ?? new Map<string, string>();
  built.set(deps, map);
  map.set(resolveTxHash(unsignedTx), what);
  if (map.size > 5000) map.delete(map.keys().next().value!);
}

export const wasPrepared = (deps: Deps, txHash: string, what: string) => built.get(deps)?.get(txHash.toLowerCase()) === what;
