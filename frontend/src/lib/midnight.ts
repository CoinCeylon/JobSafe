// Everything the web app does on Midnight, through the person's own Lace wallet:
// the worker files one anonymous complaint; SLBFE deploys the contract and registers payments.
// Loaded only when one of those buttons is pressed: it pulls in several MB of WebAssembly.
//
// What leaves the worker's device: the ZK proof, the agency id and a one-time code that blocks a second report.
// The worker's secret and the payment it belongs to are private inputs of the proof, and so is SLBFE's admin key.
//
// Lace also tells us which Midnight servers to use, so the app needs no Blockfrost key of its own (DECISIONS.md D6.1).
import "./buffer"; // must stay first
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import type { ConnectedAPI, InitialAPI } from "@midnightntwrk/dapp-connector-api";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { dappConnectorNetwork, dappConnectorProofProvider, dappConnectorWalletProviders } from "@midnightntwrk/midnight-js-dapp-connector-proof-provider";
import { FetchZkConfigProvider } from "@midnightntwrk/midnight-js-fetch-zk-config-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { CostModel } from "@midnightntwrk/midnight-js-protocol/v9";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { Contract, ledger, pureCircuits } from "../../../contracts/midnight/src/managed/complaints/contract/index.js";
import { witnesses, type ComplaintsPrivateState } from "../../../contracts/midnight/src/witnesses";
import { agencyIdOf, escrowIdOf, fromHex, secretFor } from "./secrets";

const NETWORK = "preprod";
const ZK_FILES = `${location.origin}/zk/complaints`; // served by vite.config.ts

const compiled = CompiledContract.make<Contract<ComplaintsPrivateState>>("JobSafeComplaints", Contract<ComplaintsPrivateState>).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(ZK_FILES),
);

/** `code` is an i18n key: report.<code>. "not_admin" only happens on the SLBFE desk, which is in English. */
export class ReportError extends Error {
  constructor(public code: "need_wallet" | "wallet_locked" | "no_dust" | "no_secret" | "already" | "not_enabled" | "not_admin") {
    super(code);
  }
}

/** While Lace syncs, Chrome may restart it. It is then locked, and calls fail with one of these texts. */
const explained = async <T>(work: Promise<T>): Promise<T> =>
  work.catch((e: unknown) => {
    const text = String(e) + String((e as Error)?.cause ?? "");
    throw /was shutdown|api denied|wallet is unavailable|locked/i.test(text) ? new ReportError("wallet_locked") : e;
  });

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

async function openProviders(privateState: ComplaintsPrivateState) {
  const wallet = await connectWallet();
  // Every Midnight transaction costs a little tDUST. Without any, the wallet only fails later with an unclear message.
  const dust = await wallet.getDustBalance().catch(() => null);
  if (dust?.balance === 0n) throw new ReportError("no_dust");
  const network = await dappConnectorNetwork(wallet);
  const zkConfigProvider = new FetchZkConfigProvider<"register" | "addAgency" | "fileComplaint">(ZK_FILES, {
    fetchFunc: (url, init) => fetch(url, init), // the library's own default calls fetch as a method, which browsers refuse
  });
  return {
    privateStateProvider: oneCallStore(privateState),
    publicDataProvider: indexerPublicDataProvider(network.indexer.queryURL, network.indexer.subscriptionURL),
    zkConfigProvider,
    proofProvider: await dappConnectorProofProvider(wallet, zkConfigProvider, CostModel.initialCostModel()),
    ...(await dappConnectorWalletProviders(wallet)),
    config: { networkId: network.networkId, ttlSeconds: 3600 },
  };
}

type Calls = Record<"register" | "fileComplaint", (...args: Uint8Array[]) => Promise<{ public: { txId: string } }>>;

async function call(contractAddress: string, privateState: ComplaintsPrivateState, send: (c: Calls) => Promise<{ public: { txId: string } }>) {
  const providers = await openProviders(privateState);
  try {
    const contract = await findDeployedContract(providers as never, {
      compiledContract: compiled,
      contractAddress,
      privateStateId: "jobsafe",
      initialPrivateState: privateState,
    } as never);
    return (await send((contract as unknown as { callTx: Calls }).callTx)).public.txId;
  } catch (e) {
    // The contract's own messages, see complaints.compact.
    const text = String(e) + String((e as Error)?.cause ?? "");
    if (text.includes("already complained")) throw new ReportError("already");
    if (text.includes("not a participant")) throw new ReportError("not_enabled");
    if (text.includes("not admin")) throw new ReportError("not_admin");
    throw e;
  }
}

/** Worker: one anonymous complaint. Returns the Midnight transaction id. */
export async function fileComplaint(o: { contractAddress: string; escrowId: string; licenceNo: string }): Promise<string> {
  const workerSecret = secretFor(o.escrowId);
  if (!workerSecret) throw new ReportError("no_secret");
  const agencyId = await agencyIdOf(o.licenceNo);
  return explained(call(o.contractAddress, { workerSecret, escrowId: await escrowIdOf(o.escrowId) }, (c) => c.fileComplaint(agencyId)));
}

/** SLBFE: switch on anonymous reports for one payment. */
export async function registerPayment(o: { contractAddress: string; adminKey: string; commitment: string; licenceNo: string }): Promise<string> {
  const agencyId = await agencyIdOf(o.licenceNo);
  return explained(call(o.contractAddress, { adminSecret: fromHex(o.adminKey) }, (c) => c.register(fromHex(o.commitment), agencyId)));
}

/**
 * SLBFE: put the contract on Midnight. Returns its address.
 * Only a hash of the admin key is public. The library also makes a key that could change the contract's rules later;
 * we let it go on purpose, so nobody can change them, not even SLBFE.
 */
export const deployComplaints = (adminKey: string) => explained(deploy(adminKey));
async function deploy(adminKey: string): Promise<string> {
  const privateState: ComplaintsPrivateState = { adminSecret: fromHex(adminKey) };
  const deployed = await deployContract(
    (await openProviders(privateState)) as never,
    { compiledContract: compiled, args: [pureCircuits.adminKeyOf(privateState.adminSecret!)], privateStateId: "jobsafe", initialPrivateState: privateState } as never,
  );
  return (deployed as unknown as { deployTxData: { public: { contractAddress: string } } }).deployTxData.public.contractAddress;
}

/** Is this wallet ready to pay Midnight fees? */
export const checkWallet = () => explained(check());
async function check() {
  const wallet = await connectWallet();
  const [dust, { unshieldedAddress }] = await Promise.all([wallet.getDustBalance(), wallet.getUnshieldedAddress()]);
  return { dust: dust.balance, address: unshieldedAddress };
}

/** How many reports the contract itself has counted for each licence. Free: only reads. */
export const readCounts = (contractAddress: string, licences: string[]) => explained(counts(contractAddress, licences));
async function counts(contractAddress: string, licences: string[]): Promise<number[]> {
  const { indexer } = await dappConnectorNetwork(await connectWallet());
  const found = await indexerPublicDataProvider(indexer.queryURL, indexer.subscriptionURL).queryContractState(contractAddress as never);
  if (!found) throw new Error("The contract was not found on Midnight.");
  const { complaints } = ledger(ContractState.deserialize(found.contractState.serialize()).data);
  const ids = await Promise.all(licences.map(agencyIdOf));
  return ids.map((id) => (complaints.member(id) ? Number(complaints.lookup(id).read()) : 0));
}
