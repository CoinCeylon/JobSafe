# JobSafe anonymous complaints (Midnight)

Compact contract `src/complaints.compact`: a worker proves they **paid an escrow to this agency** without revealing who they are or which escrow, and can complain **once per agency**.

| Value | Formula | Who knows it |
|---|---|---|
| `inner` | `H("jobsafe:inner", workerSecret, escrowId)` | browser → backend (`escrows.commitment`) → SLBFE |
| `commitment` | `H("jobsafe:commit", inner, agencyId)` | public Merkle leaf (SLBFE `register`) |
| `nullifier` | `H("jobsafe:null", workerSecret, agencyId)` | public after a complaint (blocks a second one) |
| `agencyId` | `sha256("jobsafe:" + licenceNo)` | public |
| `escrowId` | `sha256("jobsafe:escrow:" + escrowId)` | private witness |

`workerSecret` never leaves the worker's browser. SLBFE only sees `inner`, so it cannot compute the nullifier or link a complaint to an escrow. A complaint reveals only the agency, the nullifier and a past Merkle root.

Circuits: `register(inner, agencyId)` and `addAgency(agencyId)` (SLBFE admin only), `fileComplaint(agencyId)` (worker). Pure helpers `innerOf`, `commitmentOf`, `nullifierOf` and `adminKeyOf` are exported to JS (`pureCircuits`), so the browser computes exactly what the contract computes.

## Versions (Midnight support matrix, Preprod, Dec 2026)

Compact toolchain **0.37.0** (language 0.29.0) · compact-runtime **0.22.0** · Midnight.js **6.0.0** (`@midnightntwrk/*`) · wallet SDK 2.0.1 · proof server **9.0.2**.

## Build and test

```powershell
pnpm --filter @jobsafe/midnight compact
```

This compiles with the Compact compiler in Docker (`docker/Dockerfile`), because Compact has no Windows build. Output goes to `src/managed/complaints`. The proving keys (54 MB) are git-ignored; they are **deterministic**, so every member gets identical keys. `compact:fast` skips keys.

```powershell
pnpm --filter @jobsafe/midnight test
```

9 simulator tests, including the plan's three (counter = 2; a second complaint is rejected; an unknown secret is rejected), plus: wrong agency rejected, non-admin register rejected, historic roots, one worker with two agencies, and no secrets in public state.

## Deploy to Preprod

Use the web app: `/slbfe`, tab **Anonymous reports** (see `frontend/README.md`). It works through Lace, which needs tDUST (docs/phase0-setup-guide.md step 4).

### From the command line

Only with a Blockfrost "Midnight Preprod" project id in `MIDNIGHT_BLOCKFROST_ID`. Midnight closed its own Preprod servers in 2026, and Blockfrost takes no new accounts since 1 Dec 2026.

```powershell
docker compose up -d proof-server
```

```powershell
pnpm --filter @jobsafe/midnight cli admin-key
```

Put `MIDNIGHT_ADMIN_SECRET` and `MIDNIGHT_TEST_MNEMONIC` in `.env`, then:

```powershell
pnpm --filter @jobsafe/midnight cli deploy
```

Put `MIDNIGHT_CONTRACT_ADDRESS` in `.env`, then:

```powershell
pnpm --filter @jobsafe/midnight cli smoke JS-LIC-1001
```

`smoke` registers two workers, files two complaints and checks that a second complaint from the same worker is rejected, all on Preprod. `count <licence>` reads the public counter.
