// Files one anonymous complaint on Midnight from the worker's own browser.
// Loaded only when the worker presses "Send": it pulls in several MB of WebAssembly.
//
// What leaves this device: the ZK proof, the agency id and a one-time code that blocks a second report.
// The worker's secret and the payment it belongs to are private inputs of the proof.
import type { ConnectedAPI, InitialAPI } from "@midnightntwrk/dapp-connector-api";
import { findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { dappConnectorNetwork, dappConnectorProofProvider, dappConnectorWalletProviders } from "@midnightntwrk/midnight-js-dapp-connector-proof-provider";
import { FetchZkConfigProvider } from "@midnightntwrk/midnight-js-fetch-zk-config-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { CostModel } from "@midnightntwrk/midnight-js-protocol/v9";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { Contract } from "../../../contracts/midnight/src/managed/complaints/contract/index.js";
import { witnesses, type ComplaintsPrivateState } from "../../../contracts/midnight/src/witnesses";
import { agencyIdOf, escrowIdOf, secretFor } from "./secrets";

const NETWORK = "preprod";
const ZK_FILES = `${location.origin}/zk/complaints`; // served by vite.config.ts

const compiled = CompiledContract.make<Contract<ComplaintsPrivateState>>("JobSafeComplaints", Contract<ComplaintsPrivateState>).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(ZK_FILES),
);

/** `code` is an i18n key: report.<code>. */
export class ReportError extends Error {
  constructor(public code: "need_wallet" | "no_secret" | "already" | "not_enabled") {
    super(code);
  }
}

async function connectWallet(): Promise<ConnectedAPI> {
  const injected = Object.values((window as { midnight?: Record<string, InitialAPI> }).midnight ?? {}).find((w) => typeof w?.connect === "function");
  if (!injected) throw new ReportError("need_wallet");
  return injected.connect(NETWORK);
}

/** Midnight.js wants a private-state store. Ours lives in memory for one call: the secret stays where it was. */
function oneCallStore(initial: ComplaintsPrivateState) {
  const states = new Map<string, ComplaintsPrivateState>();
  const keys = new Map<string, unknown>();
  const unsupported = async () => {
    throw new Error("not supported");
  };
  return {
    forContract: (contractAddress: string) => ({
      contractAddress,
      set: async (id: string, s: ComplaintsPrivateState) => void states.set(id, s),
      get: async (id: string) => states.get(id) ?? initial,
      remove: async (id: string) => void states.delete(id),
      clear: async () => states.clear(),
      exportPrivateStates: unsupported,
      importPrivateStates: unsupported,
    }),
    clearAll: async () => states.clear(),
    setSigningKey: async (a: string, k: unknown) => void keys.set(a, k),
    getSigningKey: async (a: string) => keys.get(a) ?? null,
    removeSigningKey: async (a: string) => void keys.delete(a),
    clearSigningKeys: async () => keys.clear(),
    exportSigningKeys: unsupported,
    importSigningKeys: unsupported,
  };
}

export async function fileComplaint(o: { contractAddress: string; escrowId: string; licenceNo: string }): Promise<string> {
  const workerSecret = secretFor(o.escrowId);
  if (!workerSecret) throw new ReportError("no_secret");
  const privateState: ComplaintsPrivateState = { workerSecret, escrowId: await escrowIdOf(o.escrowId) };

  const wallet = await connectWallet();
  const network = await dappConnectorNetwork(wallet);
  const zkConfigProvider = new FetchZkConfigProvider<"register" | "addAgency" | "fileComplaint">(ZK_FILES);
  const providers = {
    privateStateProvider: oneCallStore(privateState),
    publicDataProvider: indexerPublicDataProvider(network.indexer.queryURL, network.indexer.subscriptionURL),
    zkConfigProvider,
    proofProvider: await dappConnectorProofProvider(wallet, zkConfigProvider, CostModel.initialCostModel()),
    ...(await dappConnectorWalletProviders(wallet)),
    config: { networkId: network.networkId, ttlSeconds: 3600 },
  };

  try {
    const contract = await findDeployedContract(providers as never, {
      compiledContract: compiled,
      contractAddress: o.contractAddress,
      privateStateId: "worker",
      initialPrivateState: privateState,
    } as never);
    const tx = await (contract as unknown as { callTx: { fileComplaint(id: Uint8Array): Promise<{ public: { txId: string } }> } }).callTx.fileComplaint(await agencyIdOf(o.licenceNo));
    return tx.public.txId;
  } catch (e) {
    // The contract's own messages, see complaints.compact.
    const text = String(e) + String((e as Error)?.cause ?? "");
    if (text.includes("already complained")) throw new ReportError("already");
    if (text.includes("not a participant")) throw new ReportError("not_enabled");
    throw e;
  }
}
