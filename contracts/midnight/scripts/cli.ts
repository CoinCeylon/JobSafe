// JobSafe complaints contract on Midnight Preprod, from the command line.
// The normal way is the web app (/slbfe, "Anonymous reports"), which uses Lace and needs no key.
// Midnight closed its own Preprod servers in Oct/Nov 2026, so this tool needs a Blockfrost "Midnight Preprod" project id
// (no new accounts since 1 Dec 2026), or MN_TEST_* addresses of another network, such as a local one.
//
//   pnpm --filter @jobsafe/midnight cli admin-key        new SLBFE admin secret (put in .env)
//   pnpm --filter @jobsafe/midnight cli deploy           deploy, prints MIDNIGHT_CONTRACT_ADDRESS
//   pnpm --filter @jobsafe/midnight cli add-agency JS-LIC-1001
//   pnpm --filter @jobsafe/midnight cli count JS-LIC-1001
//   pnpm --filter @jobsafe/midnight cli register-pending   SLBFE: switch on anonymous reports for new payments
//   pnpm --filter @jobsafe/midnight cli smoke JS-LIC-1001   register 2 workers, 2 complaints, 3rd rejected
//
// .env: MIDNIGHT_TEST_MNEMONIC (funded tNIGHT + DUST), MIDNIGHT_ADMIN_SECRET, MIDNIGHT_CONTRACT_ADDRESS,
//       MIDNIGHT_BLOCKFROST_ID, MIDNIGHT_PROOF_SERVER_PORT (default 6300, `docker compose up -d proof-server`).
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import {
  createLogger,
  EnvVarRemoteTestEnvironment,
  initializeMidnightProviders,
  MidnightWalletProvider,
  StaticProofServerContainer,
  WalletSeeds,
} from "@midnightntwrk/testkit-js";
import { CompiledComplaints, ZK_CONFIG_PATH } from "../src/contract.js";
import { agencyIdOf, escrowIdOf, fromHex, newSecret, toHex } from "../src/ids.js";
import { ledger, pureCircuits } from "../src/managed/complaints/contract/index.js";
import type { ComplaintsPrivateState } from "../src/witnesses.js";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is missing in .env`);
  return v;
};
const logger = createLogger("midnight-cli.log", ".midnight");

async function connect() {
  if (!process.env.MN_TEST_INDEXER) {
    const id = `?project_id=${need("MIDNIGHT_BLOCKFROST_ID")}`;
    Object.assign(process.env, {
      MN_TEST_NETWORK_ID: "preprod",
      MN_TEST_WALLET_NETWORK_ID: "preprod",
      MN_TEST_INDEXER: `https://midnight-preprod.blockfrost.io/api/v0${id}`,
      MN_TEST_INDEXER_WS: `wss://midnight-preprod.blockfrost.io/api/v0/ws${id}`,
      MN_TEST_NODE: `https://rpc.midnight-preprod.blockfrost.io${id}`,
      MN_TEST_NODE_WS: `wss://rpc.midnight-preprod.blockfrost.io${id}`,
    });
  }
  const env = new EnvVarRemoteTestEnvironment(logger);
  const config = await env.start(new StaticProofServerContainer(Number(process.env.MIDNIGHT_PROOF_SERVER_PORT ?? 6300)));
  const seed = WalletSeeds.fromMnemonic(need("MIDNIGHT_TEST_MNEMONIC")).masterSeed;
  const wallet = await MidnightWalletProvider.build(logger, config, seed);
  console.log("Syncing Midnight wallet (first time can take a few minutes)…");
  await wallet.start(true);
  const providers = initializeMidnightProviders<string, ComplaintsPrivateState>(wallet, config, {
    privateStateStoreName: "jobsafe-complaints",
    zkConfigPath: ZK_CONFIG_PATH,
  });
  return { env, wallet, providers, config };
}

const adminState = (): ComplaintsPrivateState => ({ adminSecret: fromHex(need("MIDNIGHT_ADMIN_SECRET")) });

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "admin-key") {
    const secret = newSecret();
    console.log(`MIDNIGHT_ADMIN_SECRET=${toHex(secret)}   ← .env only, never commit`);
    console.log(`admin key (public, stored in the contract): ${toHex(pureCircuits.adminKeyOf(secret))}`);
    return;
  }

  if (!["deploy", "add-agency", "count", "register-pending", "smoke"].includes(cmd ?? "")) {
    console.log("Commands: admin-key | deploy | add-agency <licence> | count <licence> | register-pending | smoke [licence]");
    return;
  }

  const { env, wallet, providers } = await connect();
  try {
    const open = (privateStateId: string, initialPrivateState: ComplaintsPrivateState) =>
      findDeployedContract(providers as never, {
        compiledContract: CompiledComplaints,
        contractAddress: need("MIDNIGHT_CONTRACT_ADDRESS"),
        privateStateId,
        initialPrivateState,
      } as never) as Promise<any>;

    switch (cmd) {
      case "deploy": {
        const admin = adminState();
        const deployed: any = await deployContract(providers as never, {
          compiledContract: CompiledComplaints,
          args: [pureCircuits.adminKeyOf(admin.adminSecret!)],
          privateStateId: "slbfe",
          initialPrivateState: admin,
        } as never);
        const addr = deployed.deployTxData.public.contractAddress;
        console.log(`Deployed. Add to .env:\nMIDNIGHT_CONTRACT_ADDRESS=${addr}`);
        break;
      }
      case "add-agency": {
        const c = await open("slbfe", adminState());
        const tx = await c.callTx.addAgency(agencyIdOf(arg!));
        console.log("addAgency", tx.public.txId);
        break;
      }
      case "count": {
        const state = await providers.publicDataProvider.queryContractState(need("MIDNIGHT_CONTRACT_ADDRESS"));
        if (!state) throw new Error("Contract not found");
        const l = ledger(ContractState.deserialize(state.contractState.serialize()).data);
        const id = agencyIdOf(arg!);
        console.log(`${arg}: ${l.complaints.member(id) ? l.complaints.lookup(id).read() : 0n} complaints, ${l.used.size()} total`);
        break;
      }
      case "register-pending": {
        // Payments whose worker sent a commitment and that SLBFE has not registered yet (see /slbfe, "Anonymous reports").
        const api = `${process.env.BACKEND_URL || "http://localhost:4000"}/api`;
        const getJson = async (path: string) => {
          const res = await fetch(api + path);
          if (!res.ok) throw new Error(`GET ${path} → ${res.status}`);
          return (await res.json()) as any[];
        };
        const jobs = new Map((await getJson("/job-orders")).map((j) => [j.id, j.licence_no as string]));
        const todo = (await getJson("/escrows")).filter((e) => e.commitment && !e.midnight_tx && e.stage !== "Pending" && jobs.has(e.job_order_id));
        console.log(`${todo.length} payment(s) to register`);
        if (!todo.length) break;
        const c = await open("slbfe", adminState());
        for (const e of todo) {
          const licence = jobs.get(e.job_order_id)!;
          const tx = await c.callTx.register(fromHex(e.commitment), agencyIdOf(licence));
          const res = await fetch(`${api}/tx/submitted`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "midnight_register", id: e.id, txHash: tx.public.txId }),
          });
          console.log(e.id, licence, "registered", tx.public.txId, res.ok ? "" : `but the backend answered ${res.status}`);
        }
        break;
      }
      case "smoke": {
        const licence = arg ?? "JS-LIC-1001";
        const agencyId = agencyIdOf(licence);
        const admin = await open("slbfe", adminState());
        const workers = [1, 2].map((i) => ({
          id: `smoke-worker-${Date.now()}-${i}`,
          state: { workerSecret: newSecret(), escrowId: escrowIdOf(`SMOKE-${Date.now()}-${i}`) },
        }));
        for (const w of workers) {
          const tx = await admin.callTx.register(pureCircuits.innerOf(w.state.workerSecret, w.state.escrowId), agencyId);
          console.log("register", tx.public.txId);
        }
        for (const w of workers) {
          const c = await open(w.id, w.state);
          const tx = await c.callTx.fileComplaint(agencyId);
          console.log("fileComplaint", tx.public.txId);
        }
        try {
          const again = await open(workers[0]!.id, workers[0]!.state);
          await again.callTx.fileComplaint(agencyId);
          throw new Error("SECOND COMPLAINT WAS ACCEPTED — this must not happen");
        } catch (e) {
          if (String(e).includes("must not happen")) throw e;
          console.log("second complaint rejected ✓", String((e as Error).message).slice(0, 120));
        }
        break;
      }
    }
  } finally {
    await wallet.stop();
    await env.shutdown(true);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
