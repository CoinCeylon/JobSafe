# Decisions log

Main decisions for JobSafe, newest at the bottom of each phase. Each entry: what, why, and the alternative we didn't take.

## Phase 0 — Setup and access (Fri 11 Dec 2026)

| # | Decision | Why | Alternative not taken |
|---|---|---|---|
| D0.1 | Repo root is this folder; push to the official repo `CoinCeylon/JobSafe` (`main`). | Official UniHack repo is required for submission; we have Maintain access. | A personal repo mirrored later (extra risk at deadline). |
| D0.2 | **No `Co-Authored-By` / AI attribution lines** in commits or PRs. | Team preference. | — |
| D0.3 | **pnpm workspaces** (`backend`, `frontend`, `scripts`, `contracts/midnight`); Python `ai-bot` stays outside the JS workspace. | One install for all TS packages; pnpm already on every machine. | npm workspaces; separate installs per folder. |
| D0.4 | Aiken installed as a **pinned npm devDependency** `@aiken-lang/aiken@1.1.24` (`pnpm aiken …`), not via `aikup` per machine. | Same compiler version for every member and CI; no global install; the remote PowerShell installer was blocked on this machine. | `aikup` / `irm windows.aiken-lang.org \| iex` per member. |
| D0.5 | Aiken **stdlib v4.0.0** (default for compiler 1.1.24), not v2.x as the plan says. | Matches the compiler; plan's import paths (`aiken/collection/list`, `cardano/assets`, `aiken/crypto`) are the post-v2 layout. If plan code breaks in Phase 1, fall back to v2.2.1 and log it. | stdlib v2.2.1. |
| D0.6 | Aiken project created as `jobsafe/contracts` in `contracts/aiken`; template placeholder validator removed; its CI moved to root `.github/workflows/aiken.yml` (`fmt --check`, `check -D`, `build`). | Green CI from day one; nested `.github` folders don't run. | Keep template CI in sub-folder (never runs). |
| D0.7 | Midnight proof server pinned to **`midnightntwrk/proof-server:9.0.2`** (latest stable; 10.0.0 is still RC). Override with `PROOF_SERVER_TAG`. | Reproducible; RC tags may break. Must match the Compact compiler version — re-check the compatibility matrix in Phase 3. | `latest` / `10.0.0-rc.1`. |
| D0.8 | Compact compiler on Windows: **not native**. Run it in **WSL Ubuntu** or a Linux Docker container — choose in Phase 3. No WSL Ubuntu distro is installed on the lead machine yet. | Midnight docs: Windows unsupported natively. | — |
| D0.9 | `docker-compose.yml` starts with only `proof-server`; `backend`, `ai-bot`, `frontend` services added in their phases. | Compose stays runnable at every commit. | All four services now with empty Dockerfiles. |
| D0.10 | Secrets: `.env` and `.env.*` (except `.env.example`), `*.mnemonic`, `*.skey`, `*.key`, `*.pem`, `secrets/` are git-ignored. | Plan rule: never commit seeds/keys. | — |
| D0.11 | **One branch per phase** (`phase-0-setup`, `phase-1-contracts`, `phase-2-backend`, `phase-3-midnight`, `phase-4-ai-bot`, `phase-5-frontend`, `phase-6-integration`, `phase-7-submission`, `phase-8-finale`), each cut from the latest `main` and merged into `main` only after that phase is approved. `main` starts with an empty "Initial commit". | Each phase stays isolated and reviewable; `main` always holds approved work only. | Commit everything straight to `main`. |
