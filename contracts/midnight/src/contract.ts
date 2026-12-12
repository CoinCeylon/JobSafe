import { fileURLToPath } from "node:url";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { Contract } from "./managed/complaints/contract/index.js";
import { witnesses, type ComplaintsPrivateState } from "./witnesses.js";

/** Folder with keys/ and zkir/ from `pnpm --filter @jobsafe/midnight compact`. */
export const ZK_CONFIG_PATH = fileURLToPath(new URL("./managed/complaints", import.meta.url));

export const CompiledComplaints = CompiledContract.make<Contract<ComplaintsPrivateState>>(
  "JobSafeComplaints",
  Contract<ComplaintsPrivateState>,
).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(ZK_CONFIG_PATH));
