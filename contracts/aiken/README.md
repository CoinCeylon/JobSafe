# JobSafe Cardano contracts (Aiken)

Compiler `aiken v1.1.24` (pinned in the root `package.json`) · stdlib `v4.0.0` · Plutus V3.

| Validator | Purpose | Blueprint title | Size |
|---|---|---|---|
| `jobsafe_tokens` | Mints licence / job-order tokens; SLBFE signature required | `jobsafe_tokens.jobsafe_tokens.mint` | 153 B |
| `registry` | Holds each token with its status datum; only SLBFE can update; token must stay | `registry.registry.spend` | 480 B |
| `escrow` | Agency fee: visa share → departure; refund after deadline; SLBFE dispute split | `escrow.escrow.spend` | 1,517 B |

All three take one parameter, `slbfe: VerificationKeyHash`, applied off-chain (`applyParamsToScript`) with `SLBFE_PKH`. Script addresses therefore depend on the SLBFE key.

## Commands (from repo root)

```powershell
pnpm contracts:check
```

```powershell
pnpm contracts:build
```

`build` writes `plutus.json`, which the backend imports.

## Escrow rules

| Redeemer | Who signs | Requires |
|---|---|---|
| `ReleaseVisa` | SLBFE | stage `Funded`; agency gets ≥ `fee × visa_share_bps / 10000`; rest goes back to the script with the same datum except `stage = VisaIssued` |
| `ReleaseDeparture` | SLBFE | stage `VisaIssued`; agency gets everything locked |
| `Refund` | Worker | tx validity starts **after** `deadline` (ms); worker gets everything locked |
| `Resolve { to_worker }` | SLBFE | `0 ≤ to_worker ≤ locked`; worker gets `to_worker`, agency gets the rest |

Every path allows only **one input from the escrow script** per transaction, whatever its stake key, to stop double satisfaction.

## Tests

26 tests: 20 escrow (including all 10 from the plan's table), 4 registry, 2 minting policy. Run `pnpm contracts:check`.

## Known limits (accepted for the hackathon)

- The funding transaction is not validated on-chain (it is a plain payment to the script). The backend builds the datum; a wrong datum only puts the funder's own money at risk.
- `visa_share_bps` and the new registry datum are not range-checked; SLBFE signs those transactions.
- Single SLBFE key. A 2-of-3 officer multisig is roadmap phase P3.
