# JobSafe web app (React 19, Vite, Tailwind 4)

| Page | Who | What |
|---|---|---|
| `/` | Everyone | Type a job number, or open the Telegram bot |
| `/verify/:jobId` | Job seekers | ✅ / 🟡 / ⚠️, job and agency details, proof under **Advanced**. No wallet needed |
| `/worker` | Job seekers | Pay the fee into escrow, follow the steps, get money back, report anonymously |
| `/agency` | Agencies | Send job orders, print the QR poster, see fees |
| `/slbfe` | SLBFE officers, signed in | Approve or reject jobs, issue or suspend licences, record visa and departure, settle disputes, read reports and the activity log |
| `/sign-in` | Workers, officers and agencies | One page for everybody. The menu shows only the page that belongs to the person. Without `SLBFE_PKH` on the server: one click as a sample officer or agency |
| `/record` | Everyone | What SLBFE decided, each line with its proof on Cardano |
| `/privacy` | Everyone | What is stored and what is not |

## Run

Start a backend first (`pnpm dev:backend` for Preprod, or `pnpm demo:backend` for sample data with no keys). Then:

```powershell
pnpm dev:web
```

It opens on <http://localhost:5173>. `/api` is passed on to `BACKEND_URL`.

To sign anything you need the [Lace](https://www.lace.io) browser wallet on **Preprod** with test ADA. The `/slbfe` desk opens only for the wallet whose key is `SLBFE_PKH`, and the contract refuses every other signature. `/agency` opens for the wallet of the licence's payout address.

**QR posters** point to `VITE_FRONTEND_URL`. With `localhost` a phone can't open them, so set it to the hosted address before printing.

## Anonymous reports

They need Lace with a Midnight account that has some tDUST, and the proving files on this computer:

```powershell
pnpm --filter @jobsafe/midnight compact
```

Then, on `/slbfe`, tab **Anonymous reports**:

1. **Check my Midnight wallet**, then **Deploy contract** (once). Put the line it shows in `.env` and restart the backend.
2. Keep a copy of the admin key in a password manager. It stays in this browser and is needed for step 3.
3. **Switch on** for each payment. The worker can then report from `/worker`, in the browser they paid with.
4. **Compare with Midnight** checks the report counts on JobSafe against the contract's own counter.

## Tests and build

```powershell
pnpm test:web
```

```powershell
pnpm build:web
```

Texts are in `src/i18n/{en,si,ta}.json`. The Sinhala and Tamil texts are machine-written and need a native speaker's check.
