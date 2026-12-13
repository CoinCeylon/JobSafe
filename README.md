# JobSafe

> Safe foreign-job recruitment for Sri Lanka: **verified job ads**, **fee escrow that refunds automatically**, and **anonymous but verified complaints** — built on **Cardano + Midnight** with an **AI job-ad checker bot**.

UniHack 2026 project. Work in progress — full README lands in Phase 7. See [`JobSafe-Plan.md`](JobSafe-Plan.md) for the plan and [`DECISIONS.md`](DECISIONS.md) for key decisions.

## Repo layout

```
contracts/aiken      Cardano validators (Aiken)
contracts/midnight   Midnight complaints contract (Compact)
backend              Node/TS API + Mesh tx builders
ai-bot               FastAPI AI service + Telegram bot
frontend             React + Vite portals
scripts              Preprod seed script
docs                 Architecture, adoption brief, demo script
```

## Quick start (dev)

1. `cp .env.example .env` and fill in values (never commit `.env`). Setup steps: [docs/phase0-setup-guide.md](docs/phase0-setup-guide.md).
2. `pnpm install`: also installs the pinned Aiken compiler (`pnpm aiken --version`).
3. `pnpm contracts:check`: Aiken tests.
4. `pnpm test:backend`: backend tests (offline, no keys needed).
5. `pnpm dev:backend`: API on `localhost:4000` ([endpoints](backend/README.md)).
6. `pnpm seed`: demo licences, jobs and escrows on Preprod (needs the test wallet in `.env`; chain data via Koios, no key).
7. `docker compose up -d proof-server`: Midnight proof server on `localhost:6300`.
8. `pnpm demo:backend` + `pnpm dev:bot`: the AI bot with sample data and no chain ([details](ai-bot/README.md)). Needs [uv](https://docs.astral.sh/uv/).
9. `pnpm dev:web`: web app on `localhost:5173` ([details](frontend/README.md)). Works with `pnpm dev:backend` (Preprod) or `pnpm demo:backend` (sample data).
10. `pnpm --filter @jobsafe/midnight test`: Midnight complaints contract tests ([details](contracts/midnight/README.md)).

Networks: Cardano **Preprod** and Midnight **Preprod** only.

## License

[Apache 2.0](LICENSE)
