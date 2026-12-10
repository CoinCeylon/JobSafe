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

1. `cp .env.example .env` and fill in values (never commit `.env`).
2. `pnpm install` — also installs the pinned Aiken compiler (`pnpm aiken --version`).
3. `pnpm contracts:check`
4. `docker compose up proof-server` — Midnight proof server on `localhost:6300`.

Networks: Cardano **Preprod** and Midnight **testnet** only.

## License

[Apache 2.0](LICENSE)
