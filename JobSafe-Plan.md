# JobSafe — UniHack 2026 Project Plan

> **This is the plan from the first day, kept as it was.** The finished app differs in places, for example the colours, the sign-in and the activity log. What was built: [README.md](README.md). What changed and why: [DECISIONS.md](DECISIONS.md).

> Safe foreign-job recruitment for Sri Lanka: **verified job ads**, **fee escrow that refunds automatically**, and **anonymous but verified complaints**, built on **Cardano + Midnight** with an **AI job-ad checker bot**.

| Key date | When |
|---|---|
| Today | Fri 11 Dec 2026 |
| Feature freeze | **Sun 13 Dec, 14:00** |
| Target submission | **Sun 13 Dec, 21:00** |
| Hard deadline | **Mon 14 Dec 2026, 12:00 noon** (buffer only on Monday morning) |
| Finale (top 10 pitch, 4–6 min) | Thu 17 Dec 2026, Faculty of Computing & Technology, University of Kelaniya |
| Networks | Cardano **Preprod** + Midnight **testnet** only. Never commit seed phrases or keys |

---

## Contents

1. Pitch and problem
2. Solution and users
3. Scope (MVP, stretch, cut order)
4. Architecture and main flows
5. **Build phases (0–8) with implementation details**
6. Product roadmap phases (after the hackathon)
7. Viability and adoption
8. Risks and judge Q&A
9. Submission checklist
10. Sources

---

## 1. Pitch and problem

**One line:** JobSafe stops Sri Lankans losing money to fake foreign-job agencies: every approved job carries an SLBFE signature anyone can check, the agency fee sits in escrow until the worker actually gets the visa and departs, and workers can complain without fear of retaliation.

**Problem evidence**
- Complaints against **licensed** foreign-employment agencies rose **1,904 (2023) → 3,356 (2024) → 3,459 (2025)**; **1,163 licensed agencies** have been suspended.
- SLBFE investigations found **most foreign-job ads on social media are fake** and never approved.
- A **fake website posing as SLBFE** collected job seekers' NIC numbers and personal details.
- A scam worth **~Rs. 200 million** promised hospitality jobs in Europe.
- SLBFE agency licences are **valid for one year and renewable**.

**Root causes:** workers can't tell real approved jobs from fakes; fees are paid upfront with no protection; workers fear retaliation if they complain.

## 2. Solution and users

| Problem | Feature | Technology |
|---|---|---|
| Fake ads, fake SLBFE sites | SLBFE signs each licence and job order on-chain; every ad has a QR → verify page | Cardano native tokens + Aiken registry |
| Upfront fees lost | Fee in escrow: part at visa, rest at departure, **auto-refund** after deadline | Aiken escrow validator |
| Fear of retaliation | Only real escrow users can complain, once; agency can't see who | Midnight (ZK membership + nullifier) |
| People don't check | Forward an ad/screenshot to a bot → verdict in Sinhala/Tamil/English | Vision LLM extraction + rules |
| (Stretch) Paid checks for employers/banks | Pay-per-check verification API | x402 on Cardano |

| Role | Does | Pays? |
|---|---|---|
| Job seeker / family | Checks ads, pays fee into escrow, gets refund, complains | Free |
| Licensed agency | Posts job orders, receives escrowed fees, gets "JobSafe Verified" badge | Badge fee (pilot) |
| SLBFE officer | Issues/suspends licences, approves job orders, records visa/departure, resolves disputes | Operator |
| Employer / bank / platform | Verifies jobs/agencies via API | Pay-per-check (stretch) |

## 3. Scope

**MVP (must work in the demo)**
1. SLBFE portal: issue licence, approve job order, suspend licence, record visa, record departure.
2. Public `/verify/:jobId` with QR: ✅/⚠️ badge + **Advanced** (tx hashes, explorer links).
3. Escrow: fund → visa share → departure; **refund after deadline**.
4. Telegram AI bot: ad text/screenshot → verdict.
5. Midnight: anonymous verified complaint; agency complaint count updates.

**Stretch:** reference-input check that job order is Active at funding · AI contract checker · x402 API · agency scoreboard · SLBFE 2-of-3 multisig.

**Cut order if late:** x402 → contract checker → scoreboard → Resolve UI → reference-input check.
**Never cut:** escrow + refund, verify page, bot verdict, Midnight complaint.

## 4. Architecture and main flows

```mermaid
flowchart LR
  subgraph Users
    W[Job seeker<br/>Lace wallet]
    A[Agency portal]
    S[SLBFE portal]
    T[Telegram user]
  end
  subgraph App
    FE[React + Vite]
    BE[Node/TS API<br/>Mesh SDK]
    AI[FastAPI AI service<br/>+ Telegram bot]
    DB[(Supabase)]
  end
  subgraph Cardano Preprod
    TOK[jobsafe_tokens policy]
    REG[registry validator]
    ESC[escrow validator]
  end
  subgraph Midnight testnet
    CMP[complaints contract]
    PS[Proof server - Docker]
  end
  W & A & S --> FE --> BE
  T --> AI --> BE
  BE --> DB
  BE -- unsigned tx --> FE
  FE -- CIP-30 sign + submit --> TOK & REG & ESC
  BE -- Blockfrost queries --> REG & ESC
  FE -- Midnight.js --> PS --> CMP
```

**Rule:** the backend only **builds unsigned transactions**; every signature happens in a browser wallet. The only exception is the Preprod seed script, which uses a test-only wallet from `.env` (never committed).

### Flow A — Licence and job approval

```mermaid
sequenceDiagram
  participant Ag as Agency
  participant FE as Frontend
  participant BE as Backend
  participant SL as SLBFE (Lace)
  participant CH as Cardano
  Ag->>FE: Submit job order (employer, country, salary, fee cap)
  FE->>BE: POST /api/job-orders
  SL->>FE: Approve
  FE->>BE: POST /api/job-orders/:id/approve
  BE-->>FE: unsigned tx (mint JOB_id → registry, datum Active)
  FE->>SL: signTx
  FE->>CH: submitTx
  FE->>BE: POST /api/tx/submitted
  BE-->>Ag: QR code → /verify/:id
```

### Flow B — Escrow lifecycle

```mermaid
sequenceDiagram
  participant Wk as Worker (Lace)
  participant FE as Frontend
  participant BE as Backend
  participant SL as SLBFE (Lace)
  participant CH as Cardano
  participant MN as Midnight
  Wk->>FE: Scan job QR → "Pay fee safely"
  FE->>FE: generate worker secret, commitment
  FE->>BE: build-fund (utxos, address, commitment)
  BE-->>FE: unsigned fund tx
  Wk->>CH: sign + submit (fee locked)
  SL->>MN: register(commitment)
  SL->>CH: ReleaseVisa (30% to agency)
  SL->>CH: ReleaseDeparture (rest to agency)
  Note over Wk,CH: If no departure by deadline
  Wk->>CH: Refund (all remaining to worker)
```

### Flow C — Bot check

```mermaid
sequenceDiagram
  participant U as User
  participant TG as Telegram bot
  participant AI as Vision LLM
  participant BE as Backend
  participant CH as Cardano (Blockfrost)
  U->>TG: forward ad / screenshot
  TG->>AI: extract JSON fields
  TG->>BE: POST /api/bot/check
  BE->>CH: registry lookup (cached)
  BE-->>TG: verdict + reasons
  TG-->>U: ✅ / 🟡 / ⚠️ in user's language + verify link
```

### Flow D — Anonymous complaint

```mermaid
sequenceDiagram
  participant Wk as Worker
  participant FE as Frontend
  participant PS as Proof server
  participant MN as Midnight
  participant BE as Backend
  Wk->>FE: Write complaint about agency
  FE->>PS: prove membership(secret, escrowId) + nullifier
  FE->>MN: fileComplaint(agencyId)
  FE->>BE: POST /api/complaints (text, Midnight tx)
  BE-->>FE: agency complaint count updated
```

---

## 5. Build phases with implementation details

| Phase | Name | Owner | When | Exit criteria |
|---|---|---|---|---|
| 0 | Setup and access | All | Fri AM | Everyone can push to official repo; wallets funded; tools installed |
| 1 | Cardano contracts | A | Fri → Sat AM | `aiken check` green; scripts deployed on Preprod |
| 2 | Backend and tx builders | A + B | Fri PM → Sat | All tx builders work from a script; verify endpoint returns real chain data |
| 3 | Midnight complaints | B | Fri → Sat | Complaint filed on testnet; double complaint rejected |
| 4 | AI bot | C | Fri → Sat | Bot gives correct verdicts on 20 fixtures; mock mode works |
| 5 | Frontend portals | D | Fri → Sat | All 4 views work against the API with Lace |
| 6 | Integration and E2E | All | Sun AM | Full demo runs twice end-to-end on Preprod |
| 7 | Docs, video, submission | All | Sun PM | Submitted to official repo by 21:00 |
| 8 | Finale prep | All | Mon 15 → Wed 16 | Pitch rehearsed 3 times, backup video ready |

Roles: **A** Aiken + Mesh · **B** Midnight + backend · **C** AI · **D** Frontend. With fewer people, merge A+B and C+D.

---

### Phase 0 — Setup and access (Fri morning, ~2–3 h)

**Goal:** nobody blocked by tooling later.

1. **Repo access:** confirm every member can push to the **official UniHack 2026 repo**. If not, message the organisers now.
2. **Monorepo scaffold** (see repo structure at the end of this phase), `LICENSE` = Apache 2.0, `.gitignore` includes `.env`, `node_modules`, `contracts/aiken/build`, `*.mnemonic`.
3. **Wallets:** each member installs **Lace** (or Eternl), switches to **Preprod**, gets test ADA from the Cardano testnet faucet. Create one shared **SLBFE test wallet** for the demo (mnemonic stored outside the repo). Set collateral (5 ADA) in Lace.
4. **Blockfrost:** create a Preprod project → `BLOCKFROST_PROJECT_ID`.
5. **Aiken:** install via `aikup`, then `aiken new jobsafe/contracts` inside `contracts/aiken`, add `aiken-lang/stdlib` v2.x.
6. **Midnight:** install MidSkills skills for your AI agent, run the **environment-setup** skill (Compact compiler, Midnight.js v5, proof server in Docker), get NIGHT from the testnet faucet (DUST generates automatically).
7. **Supabase:** new project, keep URL + anon key; create tables from Phase 2.
8. **Telegram:** create bot with @BotFather → `TELEGRAM_BOT_TOKEN`.
9. **Data:** start collecting 20+ real job ads (screenshots/text), real and fake, Sinhala/Tamil/English. Strip personal phone numbers.
10. **Evidence:** send the Google Form survey to job seekers/returned migrants; message 2 licensed agencies about a "JobSafe Verified" pilot.

**Repo structure**
```
jobsafe/
├── contracts/
│   ├── aiken/                 validators/, lib/jobsafe/, plutus.json
│   └── midnight/              complaints.compact, managed/, deploy.ts
├── backend/                   src/chain, src/routes, src/db
├── ai-bot/                    app/, prompts/, fixtures/
├── frontend/                  src/pages, src/lib, src/components
├── scripts/                   seed-preprod.ts
├── docs/                      architecture.md, adoption-brief.md, demo-script.md
├── .env.example
├── docker-compose.yml
├── LICENSE
└── README.md
```

**Done when:** every member has pushed a commit; every wallet has test ADA; `aiken --version`, proof server and Blockfrost key all work.

---

### Phase 1 — Cardano contracts (Aiken)

**Goal:** three on-chain scripts, tested, deployed.

**Design decisions**
- All scripts are **parameterised by `slbfe: VerificationKeyHash`**, so a worker can't put their own key in a datum and resolve disputes to themselves.
- Job details live off-chain; the registry datum stores a `details_hash` so tampering is visible.
- Escrow allows **one escrow input per transaction** to prevent double-satisfaction attacks.
- Use **≥ 10 test ADA** fees in the demo so every output stays above minimum ADA.

**`lib/jobsafe/types.ak`**
```aiken
use aiken/crypto.{VerificationKeyHash}

pub type Kind {
  Licence
  JobOrder
}

pub type Status {
  Active
  Suspended
  Revoked
}

pub type RegistryDatum {
  kind: Kind,
  ref_id: ByteArray,
  agency_licence: ByteArray,
  status: Status,
  expires_at: Int,
  details_hash: ByteArray,
}

pub type Stage {
  Funded
  VisaIssued
}

pub type EscrowDatum {
  escrow_id: ByteArray,
  worker: VerificationKeyHash,
  agency: VerificationKeyHash,
  job_order: ByteArray,
  fee: Int,
  visa_share_bps: Int,
  stage: Stage,
  deadline: Int,
}

pub type EscrowRedeemer {
  ReleaseVisa
  ReleaseDeparture
  Refund
  Resolve { to_worker: Int }
}
```

**`lib/jobsafe/utils.ak`**
```aiken
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Address, VerificationKey}
use cardano/assets
use cardano/transaction.{Input, Output}

pub fn signed_by(signatories: List<VerificationKeyHash>, key: VerificationKeyHash) -> Bool {
  list.has(signatories, key)
}

pub fn paid_to(outputs: List<Output>, key: VerificationKeyHash) -> Int {
  list.foldl(
    outputs,
    0,
    fn(o, acc) {
      if o.address.payment_credential == VerificationKey(key) {
        acc + assets.lovelace_of(o.value)
      } else {
        acc
      }
    },
  )
}

pub fn inputs_at(inputs: List<Input>, address: Address) -> Int {
  list.length(list.filter(inputs, fn(i) { i.output.address == address }))
}
```

**`validators/jobsafe_tokens.ak`**
```aiken
use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
use jobsafe/utils.{signed_by}

validator jobsafe_tokens(slbfe: VerificationKeyHash) {
  mint(_redeemer: Data, _policy_id: PolicyId, self: Transaction) {
    signed_by(self.extra_signatories, slbfe)
  }

  else(_) {
    fail
  }
}
```

**`validators/registry.ak`**
```aiken
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/assets
use cardano/transaction.{OutputReference, Transaction, find_input}
use jobsafe/types.{RegistryDatum}
use jobsafe/utils.{signed_by}

validator registry(slbfe: VerificationKeyHash) {
  spend(
    datum: Option<RegistryDatum>,
    _redeemer: Data,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(_) = datum
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let tokens = assets.without_lovelace(own_input.output.value)
    let token_stays =
      list.any(
        self.outputs,
        fn(o) {
          o.address == own_input.output.address && assets.without_lovelace(o.value) == tokens
        },
      )
    and {
      signed_by(self.extra_signatories, slbfe),
      token_stays,
    }
  }

  else(_) {
    fail
  }
}
```

**`validators/escrow.ak`**
```aiken
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval
use cardano/assets
use cardano/transaction.{InlineDatum, OutputReference, Transaction, find_input}
use jobsafe/types.{
  EscrowDatum, EscrowRedeemer, Funded, Refund, ReleaseDeparture, ReleaseVisa,
  Resolve, VisaIssued,
}
use jobsafe/utils.{inputs_at, paid_to, signed_by}

validator escrow(slbfe: VerificationKeyHash) {
  spend(
    datum: Option<EscrowDatum>,
    redeemer: EscrowRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(d) = datum
    expect Some(own_input) = find_input(self.inputs, own_ref)
    let script_address = own_input.output.address
    let locked = assets.lovelace_of(own_input.output.value)
    let sigs = self.extra_signatories
    let single_input = inputs_at(self.inputs, script_address) == 1

    when redeemer is {
      ReleaseVisa -> {
        let visa_amount = d.fee * d.visa_share_bps / 10000
        let next: Data = EscrowDatum { ..d, stage: VisaIssued }
        let continues =
          list.any(
            self.outputs,
            fn(o) {
              and {
                o.address == script_address,
                o.datum == InlineDatum(next),
                assets.lovelace_of(o.value) >= locked - visa_amount,
              }
            },
          )
        and {
          single_input,
          d.stage == Funded,
          signed_by(sigs, slbfe),
          paid_to(self.outputs, d.agency) >= visa_amount,
          continues,
        }
      }

      ReleaseDeparture ->
        and {
          single_input,
          d.stage == VisaIssued,
          signed_by(sigs, slbfe),
          paid_to(self.outputs, d.agency) >= locked,
        }

      Refund ->
        and {
          single_input,
          interval.is_entirely_after(self.validity_range, d.deadline),
          signed_by(sigs, d.worker),
          paid_to(self.outputs, d.worker) >= locked,
        }

      Resolve { to_worker } ->
        and {
          single_input,
          signed_by(sigs, slbfe),
          to_worker >= 0,
          to_worker <= locked,
          paid_to(self.outputs, d.worker) >= to_worker,
          paid_to(self.outputs, d.agency) >= locked - to_worker,
        }
    }
  }

  else(_) {
    fail
  }
}
```

**Tests (`validators/escrow_test.ak` or inline `test` blocks)** — build mock `Transaction`s with `transaction.placeholder` and cover:

| Test | Expected |
|---|---|
| ReleaseVisa signed by SLBFE, agency paid 30%, continuing datum = VisaIssued | pass |
| ReleaseVisa without SLBFE signature | fail |
| ReleaseVisa agency paid less than 30% | fail |
| ReleaseVisa continuing datum changes `fee` or `worker` | fail |
| ReleaseDeparture when stage = Funded | fail |
| Refund before deadline | fail |
| Refund after deadline, signed by worker | pass |
| Refund signed by agency | fail |
| Resolve split 60/40 signed by SLBFE | pass |
| Two escrow inputs in one tx | fail |

**Commands**
```bash
cd contracts/aiken
aiken fmt
aiken check
aiken build
```
`aiken build` writes `plutus.json` (blueprint). Validator titles follow `<module>.<validator>.<purpose>`, e.g. `escrow.escrow.spend`.

> Check imports against your installed stdlib version (`aiken.toml`); module paths changed between stdlib v1 and v2.

**Done when:** all tests pass; seed script (Phase 2) mints one licence and one job order on Preprod and you can see them in the explorer.

---

### Phase 2 — Backend and transaction builders (Node/TS + Mesh)

**Goal:** an API that reads the chain, builds unsigned transactions, and stores off-chain data.

**Packages:** `@meshsdk/core`, `express` (or `fastify`), `@supabase/supabase-js`, `@noble/hashes`, `zod`, `dotenv`.

**`backend/src/chain/scripts.ts`**
```ts
import { applyParamsToScript, resolveScriptHash, serializePlutusScript } from "@meshsdk/core";
import blueprint from "../../../contracts/aiken/plutus.json";

const SLBFE_PKH = process.env.SLBFE_PKH!;

function load(title: string) {
  const v = blueprint.validators.find((x: { title: string }) => x.title === title)!;
  const cbor = applyParamsToScript(v.compiledCode, [SLBFE_PKH]);
  const { address } = serializePlutusScript({ code: cbor, version: "V3" }, undefined, 0);
  return { cbor, address, hash: resolveScriptHash(cbor, "V3") };
}

export const escrow = load("escrow.escrow.spend");
export const registry = load("registry.registry.spend");
export const tokens = load("jobsafe_tokens.jobsafe_tokens.mint");
export { SLBFE_PKH };
```

**`backend/src/chain/data.ts`**
```ts
import { mConStr0, mConStr1, mConStr2, mConStr3, stringToHex } from "@meshsdk/core";

export const stage = { Funded: mConStr0([]), VisaIssued: mConStr1([]) };
export const status = { Active: mConStr0([]), Suspended: mConStr1([]), Revoked: mConStr2([]) };
export const kind = { Licence: mConStr0([]), JobOrder: mConStr1([]) };

export type Escrow = {
  id: string;
  workerPkh: string;
  agencyPkh: string;
  agencyAddress: string;
  jobOrder: string;
  fee: number;
  visaShareBps: number;
  deadline: number;
};

export const escrowDatum = (e: Escrow, s = stage.Funded) =>
  mConStr0([
    stringToHex(e.id),
    e.workerPkh,
    e.agencyPkh,
    stringToHex(e.jobOrder),
    e.fee,
    e.visaShareBps,
    s,
    e.deadline,
  ]);

export const registryDatum = (
  k: object,
  refId: string,
  agencyLicence: string,
  st: object,
  expiresAt: number,
  detailsHash: string,
) => mConStr0([k, stringToHex(refId), stringToHex(agencyLicence), st, expiresAt, detailsHash]);

export const redeemer = {
  visa: mConStr0([]),
  departure: mConStr1([]),
  refund: mConStr2([]),
  resolve: (toWorker: number) => mConStr3([toWorker]),
};
```

**`backend/src/chain/provider.ts`**
```ts
import { BlockfrostProvider, MeshTxBuilder } from "@meshsdk/core";

export const provider = new BlockfrostProvider(process.env.BLOCKFROST_PROJECT_ID!);
export const newTx = () => new MeshTxBuilder({ fetcher: provider, evaluator: provider });
```

**Wallet context sent by the frontend** (every build endpoint receives this):
```ts
export type WalletCtx = {
  utxos: UTxO[];
  changeAddress: string;
  collateral?: UTxO;
};
```

**Fund escrow**
```ts
export async function buildFund(e: Escrow, w: WalletCtx) {
  return newTx()
    .txOut(escrow.address, [{ unit: "lovelace", quantity: String(e.fee) }])
    .txOutInlineDatumValue(escrowDatum(e))
    .changeAddress(w.changeAddress)
    .selectUtxosFrom(w.utxos)
    .complete();
}
```

**Release visa share (SLBFE signs)**
```ts
export async function buildReleaseVisa(utxo: UTxO, e: Escrow, w: WalletCtx) {
  const visa = Math.floor((e.fee * e.visaShareBps) / 10000);
  const locked = Number(utxo.output.amount.find((a) => a.unit === "lovelace")!.quantity);
  const c = w.collateral!;
  return newTx()
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(redeemer.visa)
    .txInScript(escrow.cbor)
    .txOut(e.agencyAddress, [{ unit: "lovelace", quantity: String(visa) }])
    .txOut(escrow.address, [{ unit: "lovelace", quantity: String(locked - visa) }])
    .txOutInlineDatumValue(escrowDatum(e, stage.VisaIssued))
    .requiredSignerHash(SLBFE_PKH)
    .txInCollateral(c.input.txHash, c.input.outputIndex, c.output.amount, c.output.address)
    .changeAddress(w.changeAddress)
    .selectUtxosFrom(w.utxos)
    .complete();
}
```

**Refund (worker signs, after deadline)**
```ts
import { SLOT_CONFIG_NETWORK, unixTimeToEnclosingSlot } from "@meshsdk/core";

export async function buildRefund(utxo: UTxO, e: Escrow, w: WalletCtx) {
  const locked = utxo.output.amount.find((a) => a.unit === "lovelace")!.quantity;
  const c = w.collateral!;
  const from = unixTimeToEnclosingSlot(Date.now() - 60_000, SLOT_CONFIG_NETWORK.preprod);
  return newTx()
    .spendingPlutusScriptV3()
    .txIn(utxo.input.txHash, utxo.input.outputIndex, utxo.output.amount, utxo.output.address)
    .txInInlineDatumPresent()
    .txInRedeemerValue(redeemer.refund)
    .txInScript(escrow.cbor)
    .txOut(w.changeAddress, [{ unit: "lovelace", quantity: locked }])
    .invalidBefore(from)
    .requiredSignerHash(e.workerPkh)
    .txInCollateral(c.input.txHash, c.input.outputIndex, c.output.amount, c.output.address)
    .changeAddress(w.changeAddress)
    .selectUtxosFrom(w.utxos)
    .complete();
}
```
`ReleaseDeparture` and `Resolve` follow the same shape as `buildReleaseVisa` (no continuing output; pay agency / split).

**Mint licence or job order (SLBFE signs)**
```ts
export async function buildMintRecord(
  refId: string,
  datum: object,
  w: WalletCtx,
) {
  const name = stringToHex(refId);
  const unit = tokens.hash + name;
  const c = w.collateral!;
  return newTx()
    .mintPlutusScriptV3()
    .mint("1", tokens.hash, name)
    .mintingScript(tokens.cbor)
    .mintRedeemerValue(mConStr0([]))
    .txOut(registry.address, [
      { unit: "lovelace", quantity: "2000000" },
      { unit, quantity: "1" },
    ])
    .txOutInlineDatumValue(datum)
    .requiredSignerHash(SLBFE_PKH)
    .txInCollateral(c.input.txHash, c.input.outputIndex, c.output.amount, c.output.address)
    .changeAddress(w.changeAddress)
    .selectUtxosFrom(w.utxos)
    .complete();
}
```
Suspend/revoke = spend the registry UTxO and re-create it with the same token and a new datum (`status = Suspended`).

**Details hash (tamper evidence)**
```ts
import { blake2b } from "@noble/hashes/blake2b";
import { bytesToHex } from "@noble/hashes/utils";

const canonical = (o: Record<string, unknown>) =>
  JSON.stringify(Object.keys(o).sort().reduce((a, k) => ({ ...a, [k]: o[k] }), {}));

export const detailsHash = (o: Record<string, unknown>) =>
  bytesToHex(blake2b(new TextEncoder().encode(canonical(o)), { dkLen: 32 }));
```

**Verify logic (`GET /api/verify/job/:id`)**
1. Load job order from Supabase.
2. `provider.fetchAddressUTxOs(registry.address, tokens.hash + stringToHex("JOB_" + id))`.
3. Decode the inline datum (`deserializeDatum`), read `status`, `expires_at`, `details_hash`.
4. Recompute `detailsHash(job.details_json)` and compare.
5. Do the same for the agency licence.
6. Return `{ verdict, job, licence, complaints, txHashes, explorerLinks }`.

**Endpoints**

| Method | Endpoint | Who | Returns |
|---|---|---|---|
| POST | `/api/licences` | SLBFE | unsigned mint tx |
| PATCH | `/api/licences/:no/status` | SLBFE | unsigned registry update tx |
| POST | `/api/job-orders` | Agency | job order (pending) |
| POST | `/api/job-orders/:id/approve` | SLBFE | unsigned mint tx |
| GET | `/api/verify/job/:id` | Public | verdict + chain data |
| GET | `/api/verify/licence/:no` | Public | licence status |
| POST | `/api/escrows/build-fund` | Worker | unsigned fund tx |
| POST | `/api/escrows/:id/build-visa` | SLBFE | unsigned tx |
| POST | `/api/escrows/:id/build-departure` | SLBFE | unsigned tx |
| POST | `/api/escrows/:id/build-refund` | Worker | unsigned tx |
| POST | `/api/escrows/:id/build-resolve` | SLBFE | unsigned tx |
| POST | `/api/tx/submitted` | Frontend | records tx hash + new stage |
| POST | `/api/complaints` | Worker | stored complaint |
| GET | `/api/agencies/:no/score` | Public | complaints, escrows, refunds |
| POST | `/api/bot/check` | AI service | verdict |

**Supabase tables**
```sql
create table agencies (
  licence_no text primary key,
  name text not null,
  pkh text,
  address text,
  status text default 'Active',
  expires_at bigint,
  token_unit text,
  tx_hash text
);

create table job_orders (
  id text primary key,
  licence_no text references agencies,
  employer text, country text, job_title text,
  salary numeric, currency text, fee_cap numeric,
  details_json jsonb, details_hash text,
  status text default 'Pending',
  token_unit text, tx_hash text
);

create table escrows (
  id text primary key,
  job_order_id text references job_orders,
  worker_pkh text, agency_pkh text,
  fee bigint, visa_share_bps int, deadline bigint,
  stage text default 'Funded',
  commitment text,
  utxo_ref text,
  tx_hashes jsonb default '[]'
);

create table complaints (
  id uuid primary key default gen_random_uuid(),
  licence_no text references agencies,
  category text, body text, midnight_tx text,
  created_at timestamptz default now()
);

create table bot_checks (
  id uuid primary key default gen_random_uuid(),
  verdict text, extracted jsonb,
  created_at timestamptz default now()
);
```

**Seed script `scripts/seed-preprod.ts`** (test wallet only): creates 2 licences (one Active, one Suspended), 3 job orders (2 approved, 1 pending), and 1 escrow already past its deadline for the refund demo.
```ts
import { MeshWallet } from "@meshsdk/core";
import { provider } from "../backend/src/chain/provider";

const slbfe = new MeshWallet({
  networkId: 0,
  fetcher: provider,
  submitter: provider,
  key: { type: "mnemonic", words: process.env.SLBFE_TEST_MNEMONIC!.split(" ") },
});
```

**Done when:** a script can mint a job order, fund an escrow, release visa share and refund another escrow on Preprod; `/api/verify/job/:id` returns live data.

---

### Phase 3 — Midnight complaints contract

**Goal:** prove "I really used an escrow with this agency" without revealing who, and allow only one complaint per escrow participant per agency.

**Steps**
1. With MidSkills installed, ask your AI agent to start from the **private voting template** (it already has Merkle membership + nullifiers).
2. Adapt it to the design below. Keep `escrowId` and the secret **private witnesses**, never public arguments, or the complaint links back to the escrow.
3. Export a **pure circuit** for the commitment so the browser computes exactly the same hash as the contract.
4. Compile with the Compact compiler, run the proof server in Docker, deploy to testnet with the template's deploy script, save the contract address to `.env`.

**Contract design (pseudocode close to Compact — generate the real code from the template)**
```compact
pragma language_version >= 0.16;
import CompactStandardLibrary;

export ledger participants: HistoricMerkleTree<16, Bytes<32>>;
export ledger used: Set<Bytes<32>>;
export ledger complaints: Map<Bytes<32>, Counter>;
export ledger admin: Bytes<32>;

witness workerSecret(): Bytes<32>;
witness escrowId(): Bytes<32>;
witness adminSecret(): Bytes<32>;
witness membershipPath(c: Bytes<32>): MerkleTreePath<16, Bytes<32>>;

export pure circuit commitmentOf(sk: Bytes<32>, eid: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([sk, eid]);
}

export circuit register(commitment: Bytes<32>): [] {
  assert(persistentHash<Bytes<32>>(adminSecret()) == admin, "not admin");
  participants.insert(disclose(commitment));
}

export circuit fileComplaint(agencyId: Bytes<32>): [] {
  const sk = workerSecret();
  const c = commitmentOf(sk, escrowId());
  const path = membershipPath(c);
  assert(participants.checkRoot(disclose(merkleTreePathRoot<16, Bytes<32>>(path))), "not a participant");
  const n = persistentHash<Vector<2, Bytes<32>>>([sk, agencyId]);
  assert(!used.member(disclose(n)), "already complained");
  used.insert(disclose(n));
  complaints.lookup(disclose(agencyId)).increment(1);
}
```
Initialise each agency's counter when its licence is issued (admin circuit), or follow the template's map-of-counters pattern.

**How it connects**
- Worker browser: on "Pay fee safely", generate a random 32-byte `workerSecret`, store it in Midnight private state, compute `commitmentOf(secret, escrowId)`, send only the commitment to the backend with the fund request.
- SLBFE portal: when an escrow is confirmed on Cardano, call `register(commitment)` (admin wallet in the browser).
- Complaint page: call `fileComplaint(agencyIdHash)`; the proof server generates the ZK proof locally; then POST the complaint text + Midnight tx id to the backend.
- `agencyIdHash = sha256("jobsafe:" + licenceNo)`, computed the same way everywhere.

**Tests:** register 2 commitments; file a complaint from each → counter = 2; same worker files again → rejected; unknown secret → rejected.

**Time-box:** if not deployed to testnet by **Sat 18:00**, run it against a local proof server for the demo and keep deployment as the last task.

**Done when:** a complaint is filed on testnet from the UI and the second attempt is rejected.

---

### Phase 4 — AI bot and service (Python)

**Goal:** a Telegram bot that turns any job ad into a clear verdict.

**Packages:** `fastapi`, `uvicorn`, `python-telegram-bot` (v21+), `httpx`, `pydantic`, provider SDK of your choice.

**Extraction schema**
```python
from pydantic import BaseModel

class JobAd(BaseModel):
    agency_name: str | None = None
    licence_no: str | None = None
    job_order_id: str | None = None
    country: str | None = None
    job_title: str | None = None
    salary: float | None = None
    currency: str | None = None
    contact_phone: str | None = None
    fee_demanded: float | None = None
    payment_method: str | None = None
    language: str = "en"
    red_flags: list[str] = []
```

**Extraction prompt (`prompts/extract.md`)**
```
You read foreign-job advertisements from Sri Lanka in Sinhala, Tamil or English.
Return only JSON matching this schema: {schema}.
Fill red_flags with any of: payment_to_personal_account, whatsapp_only_contact,
no_slbfe_registration_needed, urgent_pressure, fee_above_normal, no_licence_number.
Use null when a field is not present. Detect the ad's language as si, ta or en.
```

**Provider interface with mock mode**
```python
import json, os, pathlib

FIXTURES = pathlib.Path(__file__).parent.parent / "fixtures"

async def extract(text: str, image: bytes | None) -> JobAd:
    if os.getenv("AI_PROVIDER", "mock") == "mock":
        key = "fake" if "urgent" in text.lower() or not text else "real"
        return JobAd(**json.loads((FIXTURES / f"{key}.json").read_text()))
    return await call_vision_llm(text, image)
```

**Verdict rules (in backend `/api/bot/check`, so web and bot share them)**
```python
def verdict(ad, licence, job):
    if licence is None or licence["status"] != "Active":
        return "HIGH_RISK", ["Agency licence not found or not active"]
    if job is None or job["status"] != "Active":
        return "CAUTION", ["Licensed agency, but this job is not SLBFE-approved"]
    reasons = []
    if ad.country and ad.country.lower() != job["country"].lower():
        reasons.append("Country differs from the approved job")
    if ad.salary and abs(ad.salary - job["salary"]) / job["salary"] > 0.10:
        reasons.append("Salary differs from the approved job")
    if ad.fee_demanded and ad.fee_demanded > job["fee_cap"]:
        reasons.append("Fee is above the approved cap")
    reasons += ad.red_flags
    return ("VERIFIED" if not reasons else "CAUTION"), reasons
```

**Bot handler**
```python
from telegram import Update
from telegram.ext import Application, ContextTypes, MessageHandler, filters

async def on_message(update: Update, ctx: ContextTypes.DEFAULT_TYPE):
    msg = update.message
    image = None
    if msg.photo:
        f = await msg.photo[-1].get_file()
        image = bytes(await f.download_as_bytearray())
    text = msg.text or msg.caption or ""
    ad = await extract(text, image)
    result = await backend_check(ad)
    await msg.reply_text(render(result, ad.language))

def main():
    app = Application.builder().token(os.environ["TELEGRAM_BOT_TOKEN"]).build()
    app.add_handler(MessageHandler(filters.TEXT | filters.PHOTO, on_message))
    app.run_polling()
```

**Reply templates** (`render`) in `si`, `ta`, `en`:
- ✅ "SLBFE-approved job. Agency licence valid until … Pay only through JobSafe escrow: {link}"
- 🟡 "Licensed agency, but: {reasons}. Ask the agency for the JobSafe QR before paying."
- ⚠️ "High risk: {reasons}. Do not pay. Report to SLBFE hotline 1989." *(verify the hotline number before demo)*

**Evaluation:** run all 20 fixtures through `extract` + `verdict`, record accuracy in `docs/ai-eval.md` (judges like numbers).

**Stretch — contract checker:** same extraction on a contract photo/PDF → compare salary, hours, country, duration with the job order → list mismatches.

**Done when:** 20 fixtures give the expected verdict; bot replies in all three languages; `AI_PROVIDER=mock` works with no keys.

---

### Phase 5 — Frontend (React + Vite + Tailwind)

**Goal:** four simple views a non-technical judge understands in seconds.

**Packages:** `@meshsdk/react`, `@meshsdk/core`, `react-router-dom`, `qrcode.react`, `@tanstack/react-query`, Midnight.js (from the template).

**Wallet setup**
```tsx
import { MeshProvider } from "@meshsdk/react";

export default function App() {
  return (
    <MeshProvider>
      <Router />
    </MeshProvider>
  );
}
```

**Sign-and-submit helper (used by every action)**
```tsx
import { useWallet } from "@meshsdk/react";

export function useChainAction() {
  const { wallet } = useWallet();
  return async (endpoint: string, body: object, meta: object) => {
    const utxos = await wallet.getUtxos();
    const changeAddress = await wallet.getChangeAddress();
    const collateral = (await wallet.getCollateral())[0];
    const { unsignedTx } = await api.post(endpoint, { ...body, utxos, changeAddress, collateral });
    const signed = await wallet.signTx(unsignedTx, true);
    const txHash = await wallet.submitTx(signed);
    await api.post("/api/tx/submitted", { ...meta, txHash });
    return txHash;
  };
}
```

**Pages**

| Route | Content | Key components |
|---|---|---|
| `/` | Problem, how it works, "Check a job" input, bot link | Hero, StepCards |
| `/verify/:jobId` | Big ✅/🟡/⚠️ badge, job details, licence status, complaint count, **Advanced** drawer with tx hashes + explorer links | VerdictBadge, AdvancedDrawer |
| `/worker` | Connect wallet, "Pay fee safely" from QR, escrow timeline (Funded → Visa → Departed / Refunded), Refund button (enabled after deadline), complaint form | EscrowTimeline, ComplaintForm |
| `/agency` | Submit job order, list approvals, download QR poster, see escrows/payouts | JobOrderForm, QrPoster |
| `/slbfe` | Tabs: Licences · Job approvals · Escrows (Record visa, Record departure, Resolve) · Midnight registrations | ActionTable |
| `/agencies` (stretch) | Public scoreboard | ScoreTable |

**QR poster**
```tsx
import { QRCodeSVG } from "qrcode.react";

export const QrPoster = ({ id }: { id: string }) => (
  <QRCodeSVG value={`${import.meta.env.VITE_FRONTEND_URL}/verify/${id}`} size={220} />
);
```

**UX rules (from the kickoff)**
- Plain words: "Pay fee safely", "Get my money back", not "spend UTxO".
- Hashes only inside **Advanced**.
- Every action shows a pending state, then a green "Done" with the explorer link.
- Language switch (EN / සිං / தமிழ்) on the verify page.

#### UI design plan

**Who we design for:** a job seeker on a cheap Android phone, often reading Sinhala or Tamil, who has never used a crypto wallet. Also a busy SLBFE officer on a laptop, and a judge who has 10 seconds per screen.

**Design principles**
1. **Verdict first.** Every check result is one big coloured badge plus one sentence. Details come after it; hashes live only in **Advanced**.
2. **Mobile first** for `/`, `/verify`, `/worker` (designed at 360 px, then scaled up). Laptop first for `/agency` and `/slbfe` (tables).
3. **Plain words** in all three languages. Glossary below; never "UTxO", "datum", "redeemer" or "mint" outside Advanced.
4. **Every action has 4 states:** idle → waiting for wallet → submitted (pending, with spinner and "can take ~20 s") → ✅ Done with explorer link. Error states say what to do next ("Switch Lace to Preprod", "You cancelled the signature. Try again").
5. **Trust cues:** the SLBFE-signed badge, the agency licence expiry, and the complaint count are always visible together on `/verify`.

**Design tokens (Tailwind theme)**

| Token | Value | Use |
|---|---|---|
| `verified` | green-600 `#16a34a` / bg green-50 | ✅ SLBFE-approved |
| `caution` | amber-500 `#f59e0b` / bg amber-50 | 🟡 licensed but not approved, or a mismatch |
| `danger` | red-600 `#dc2626` / bg red-50 | ⚠️ high risk / suspended |
| `brand` | indigo-700 `#4338ca` | buttons, links, header |
| `ink` / `muted` | slate-900 / slate-500 | text |
| Font | Inter + **Noto Sans Sinhala** + **Noto Sans Tamil** (Google Fonts) | Sinhala/Tamil glyphs need their own fonts |
| Sizes | base 16 px; verdict headline 28–32 px; min tap target 44 px | readability on phones |

Badges never rely on colour alone: each pairs an icon (✅ 🟡 ⚠️) with a word, so they work for colour-blind users and on bad screens. Contrast is at least WCAG AA.

**Shared components**

| Component | Notes |
|---|---|
| `AppHeader` | Logo, language switch (EN / සිං / தமிழ்), "Connect wallet" (hidden on `/verify`) |
| `VerdictBadge` | `verified` / `caution` / `danger`; icon + title + one-line reason; full width on mobile |
| `InfoCard` | Label/value rows (agency, licence expiry, country, salary, fee cap) |
| `AdvancedDrawer` | Collapsed by default; tx hashes, policy id, details hash match ✓/✗, Cardanoscan links |
| `StepTimeline` | Funded → Visa → Departed, or → Refunded; current step highlighted, dates under each step |
| `ActionButton` | Wraps `useChainAction`; renders the 4 action states above |
| `TxToast` | Bottom toast: pending → Done + "View on explorer" |
| `ActionTable` | SLBFE/agency tables: status pill + one primary action per row |
| `QrPoster` | A4 printable: QR, job title, country, salary, "Scan before you pay" in 3 languages |
| `EmptyState` / `ErrorState` | Friendly text + next step |

**Screen wireframes (low-fi)**

```
/verify/:jobId (mobile)            /worker (mobile)
┌────────────────────────┐        ┌────────────────────────┐
│ JobSafe      EN|සිං|தமி │        │ JobSafe   [Connect ▸] │
├────────────────────────┤        ├────────────────────────┤
│ ✅ SLBFE-approved job   │        │ Hotel Room Attendant  │
│ Pay only via JobSafe   │        │ Qatar · fee LKR 120k  │
├────────────────────────┤        │ [ Pay fee safely ]     │
│ Hotel Room Attendant   │        ├────────────────────────┤
│ Qatar · QAR 1,800/mo   │        │ ● Funded   12 Dec      │
│ Fee cap LKR 150,000    │        │ ● Visa     —           │
│ Agency: Blue Lotus     │        │ ○ Departed —           │
│ Licence valid → Dec 27 │        │ Refund opens 20 Dec    │
│ Complaints: 0          │        │ [ Get my money back ]  │
├────────────────────────┤        ├────────────────────────┤
│ [ Pay fee safely ▸ ]   │        │ Problem with agency?   │
│ ▸ Advanced             │        │ [ Report anonymously ] │
└────────────────────────┘        └────────────────────────┘

/slbfe (laptop)
┌───────────────────────────────────────────────────────────┐
│ JobSafe · SLBFE officer          Lace: addr…9f ✓ Preprod  │
│ [Licences] [Job approvals (1)] [Escrows (3)] [Midnight]   │
├───────────────────────────────────────────────────────────┤
│ Job       Agency        Country  Salary   Status  Action  │
│ JOB-…003  Blue Lotus    Romania  EUR 750  Pending [Approve]│
└───────────────────────────────────────────────────────────┘
```

`/` (landing): hero "Is this foreign job real?" + paste-a-job-ID/scan-QR box + bot link; 3 step cards (Check · Pay safely · Report safely); 3 problem numbers with sources.
`/agency`: job order form (left) + my job orders table with status pills and "Download QR poster" (right).

**Plain-word glossary (EN → used in UI)**

| Technical | UI text |
|---|---|
| Fund escrow | Pay fee safely |
| Refund | Get my money back |
| ReleaseVisa / ReleaseDeparture | Record visa issued / Record departure |
| Mint job order | Approve job |
| Suspend licence | Suspend agency |
| Midnight register / fileComplaint | Enable anonymous reports / Report anonymously |
| Tx hash | Receipt number (Advanced only) |

All UI strings live in `frontend/src/i18n/{en,si,ta}.json` from day one. A native speaker reviews si/ta before the demo.

**Design deliverables and timing**
1. **Sat 12 Dec AM (parallel to Phase 2–4, role D):** clickable mockups of `/verify` (all 3 verdicts), `/worker` (timeline states) and `/slbfe` (approvals tab) with fake data from `scripts/seed-data.json`. Team agrees on them before coding.
2. **Sat PM:** implement tokens and shared components first, then pages in demo order: `/verify` → `/worker` → `/slbfe` → `/agency` → `/`.
3. **Sun AM (Phase 6):** check at 360 px and 1280 px, in all three languages, and in Lace error cases.

**Done when:** each view works against the real API with Lace on Preprod; every action shows all 4 states; `/verify` and `/worker` are usable at 360 px in EN/SI/TA.

---

### Phase 6 — Integration and end-to-end testing (Sun morning)

**Goal:** the full demo works twice in a row without touching code.

**E2E script (run manually, tick each line)**
1. Seed Preprod (`npm run seed`).
2. Bot: forward fake ad → ⚠️; forward real ad → ✅ with link.
3. Open link → verify page ✅ → Advanced → explorer shows the mint tx.
4. Worker funds escrow (Lace) → timeline "Funded".
5. SLBFE registers Midnight commitment.
6. SLBFE "Record visa" → agency receives 30% (check explorer).
7. SLBFE "Record departure" → agency receives the rest.
8. Seeded expired escrow → worker "Get my money back" → refund on explorer.
9. Worker files complaint → count +1; second attempt rejected.
10. SLBFE suspends a licence → verify page turns ⚠️ immediately.

**Also test:** fresh clone on a different laptop with only the README; wrong network in Lace (clear error message); rejected signature (UI recovers).

**Done when:** steps 1–10 pass twice; fresh-clone setup takes under 30 minutes.

---

### Phase 7 — Docs, video, submission (Sun afternoon)

**README sections**
1. Title, one-line pitch, demo video link
2. Problem (with numbers + sources)
3. Solution and features
4. Architecture diagram + flows
5. Why Cardano, why Midnight, why AI
6. Who it's for, who pays, how it's sustained
7. Setup: prerequisites, `.env.example` walkthrough, `docker compose up`, seed, run bot
8. Deployed Preprod script addresses, Midnight contract address, sample tx hashes
9. Tests (`aiken check` output, Midnight tests, AI eval accuracy)
10. Team, license

**`.env.example`**
```
NETWORK=preprod
BLOCKFROST_PROJECT_ID=
SLBFE_PKH=
SLBFE_TEST_MNEMONIC=
SUPABASE_URL=
SUPABASE_ANON_KEY=
TELEGRAM_BOT_TOKEN=
AI_PROVIDER=mock
AI_API_KEY=
MIDNIGHT_NETWORK=testnet
MIDNIGHT_PROOF_SERVER_URL=http://localhost:6300
MIDNIGHT_CONTRACT_ADDRESS=
BACKEND_URL=http://localhost:4000
VITE_FRONTEND_URL=http://localhost:5173
```

**`docker-compose.yml` services:** `backend`, `ai-bot`, `frontend`, `proof-server`.

**Demo video (2–4 min)**

| Time | Shot |
|---|---|
| 0:00–0:20 | Problem: numbers + a real fake ad |
| 0:20–0:50 | Fake ad → bot → ⚠️ |
| 0:50–1:20 | Real ad QR → ✅ → Advanced → explorer |
| 1:20–2:00 | Fund escrow → visa → 30% released |
| 2:00–2:30 | Expired escrow → refund |
| 2:30–3:00 | Anonymous complaint (Midnight), second attempt rejected |
| 3:00–3:30 | Who pays, pilot path, close |

Record with OBS at 1080p, voice-over recorded separately, captions on.

**Submission (by 21:00 Sun):** push to official repo · video link in README · tag `v1.0-submission` · one member re-clones and runs it.

---

### Phase 8 — Finale prep (Mon 15 → Wed 16, if top 10)

1. **Pitch deck (8–10 slides):** hook story · problem numbers · solution · live demo slot · why blockchain · viability (users, payer, pilot, survey results) · roadmap · team · ask.
2. **Live demo:** pre-funded wallets, seeded data, bot ready, mobile hotspot as backup internet.
3. **Backup:** the demo video on a USB and laptop in case Preprod or Wi-Fi fails.
4. **Rehearse 3 times** to 4–6 minutes; assign who answers which judge question (Section 8).

---

## 6. Product roadmap phases (after the hackathon)

| Phase | When | Goal | Key work |
|---|---|---|---|
| **P1 — Hackathon MVP** | Dec 2026 | Prove it works | Everything above on testnets |
| **P2 — Voluntary agency pilot** | Jan–Mar 2027 | First real users | 3–5 licensed agencies, passkey wallet onboarding, WhatsApp bot, PDPA-compliant data handling, LKR payment partner research |
| **P3 — SLBFE pilot** | Apr–Sep 2027 | Official signatures | One destination country, SLBFE 2-of-3 officer multisig, departure records from SLBFE systems, security audit |
| **P4 — Scale** | Late 2027 → | Standard practice | Mainnet, licence-renewal integration, paid verification API (x402) for employers/banks, other labour-sending countries, study-abroad agents |

## 7. Viability and adoption

- **Users:** job seekers and families; licensed agencies; SLBFE; foreign employers.
- **Payer:** SLBFE as operator (licensing and registration revenue already exists); agencies pay for the badge in P2; pay-per-check API (P4).
- **Running cost:** a few small transaction fees per escrow step (measure on Preprod and state the number) plus modest hosting.
- **Why it's still running in a year:** SLBFE needs a scam fix; agencies need trust to win customers; escrow and API fees fund operations.
- **Assumptions (state openly):** SLBFE willing to pilot; agencies accept staged payment; production payments via an LKR stablecoin or a licensed bank following the on-chain rules.
- **Evidence:** survey results + any agency replies (put them in the README and pitch).

## 8. Risks and judge Q&A

| Question | Answer |
|---|---|
| Why not an SLBFE database? | Fake SLBFE sites already exist. A signed approval can be checked anywhere without trusting a website. Refunds are enforced by code, not an officer's decision. |
| What if an SLBFE officer is bribed? | P3 uses a 2-of-3 officer multisig; every approval, release and suspension is public and permanent. |
| Will SLBFE use a student project? | Open source (Apache 2.0), SLBFE can run it; P2 needs only volunteer agencies. |
| Crypto is risky in Sri Lanka | Demo uses test ADA; production uses an LKR stablecoin or bank-held funds following the on-chain rules. |
| Workers can't use wallets | P2 onboarding uses an app-created passkey wallet; workers only see "Pay fee safely" and "Get my money back". |
| Agencies will resist escrow | Verified agencies win customers from scammers; later a licence-renewal requirement. |
| Complaint spam? | Only escrow participants can complain, once per agency (nullifier). |
| Can a worker cheat the agency? | Scripts are parameterised by SLBFE's key, so workers can't resolve disputes themselves; refunds only after the deadline, and only of what's still locked. |
| Data protection? | PDPA core rules apply from 1 Jan 2027; no NIC/passport data on-chain; Midnight keeps worker identity private. |

## 9. Submission checklist

- [ ] Code in the **official UniHack 2026 GitHub repo**
- [ ] `LICENSE` = Apache 2.0
- [ ] README explains who it's for, how it's sustained, and why blockchain/privacy adds value
- [ ] Fresh clone runs with README steps + `docker compose up`
- [ ] `AI_PROVIDER=mock` works without paid keys
- [ ] Works with **Lace or Eternl** on **Preprod**
- [ ] No seed phrases, private keys or tokens in the repo or git history
- [ ] Demo video 2–4 min linked in README
- [ ] `aiken check` passes, output in README
- [ ] Submitted by **Sun 13 Dec, 21:00** (hard deadline Mon 14 Dec, 12:00)

## 10. Sources

- UniHack 2026 rules, deadlines and judging: https://www.coinceylon.com/unihack2026/
- Complaints against licensed agencies, suspensions: https://www.themorning.lk/articles/O34VFBefOjQa07GHdxFZ
- Most social-media job ads fake (SLBFE): https://hirunews.lk/en/428087/increase-in-foreign-job-scams-via-social-media
- Fake SLBFE website collecting NIC data: https://www.dailymirror.lk/recomended-news/Fake-website-misuses-Foreign-Bureau-name-to-collect-job-seekers-personal-data/277-351079
- Rs. 200M Europe job scam arrests: https://www.adaderana.lk/news.php?nid=113373
- SLBFE licence valid one year, renewable: https://www.slbfe.lk/?p=965
- PDPA core provisions from 1 Jan 2027: https://www.ft.lk/front-page/Data-protection-compliance-regime-takes-effect-on-1-Jan-2027/44-795776
- Cardano joins x402: https://cryptopotato.com/cardano-joins-solana-xrpl-in-ai-agent-payments-race-as-ada-gains-6/
