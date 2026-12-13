# JobSafe AI bot (Python 3.12, uv)

Send it a foreign-job ad as text or a picture. It replies ✅ VERIFIED, 🟡 CAREFUL or ⚠️ HIGH RISK in the ad's language (Sinhala, Tamil or English).

```
ad → extract (Gemini or Claude, or offline rules) → POST /api/bot/check → reply in si / ta / en
```

The AI only **reads** the ad. The verdict comes from the backend, which compares what was read with the SLBFE registry on-chain. An ad that says "this job is verified" changes nothing.

## Run

Needs [uv](https://docs.astral.sh/uv/) (it installs Python and the packages by itself) and a `.env` (copy `.env.example`). Run these from the repository root.

1. Start a backend. With real Preprod data:

   ```powershell
   pnpm dev:backend
   ```

   Or with no keys at all (sample registry in memory, nothing on-chain):

   ```powershell
   pnpm demo:backend
   ```

2. Start the Telegram bot (needs `TELEGRAM_BOT_TOKEN`). Run it on one computer only: Telegram allows one running copy per bot.

   ```powershell
   pnpm dev:bot
   ```

   Or try it without Telegram: `POST http://localhost:8000/check` with `{"text": "..."}`, or the page at <http://localhost:8000/docs>:

   ```powershell
   pnpm dev:ai
   ```

| `.env` | Effect |
|---|---|
| `AI_PROVIDER=mock` (default) | Offline rules. No key, no cost. Text ads only: for a picture it asks the user to type the text. |
| `AI_PROVIDER=gemini` + `AI_API_KEY` | Gemini reads text and pictures (default model `gemini-3.1-flash-lite`). Key: <https://aistudio.google.com/apikey>. **On the free tier Google may use what is sent to improve its products**, so use the paid tier for real users. |
| `AI_PROVIDER=anthropic` + `AI_API_KEY` | Claude reads text and pictures (default model `claude-opus-5-5`). |
| `AI_MODEL` | Optional: another model from the same provider, e.g. `gemini-3.8-flash` (a little stronger, slower, costs more). |

If an AI call fails, text ads fall back to the offline rules.

## Safety rules in the code

- If the registry or the AI can't be reached, the answer is "don't pay anything yet". It is never a positive verdict.
- A picture that can't be read is never judged by its caption.
- Ads and phone numbers are not logged. The backend stores the verdict and the extracted fields without the phone number.
- ✅ means the job and the agency are approved. It can't prove that the **sender** is the agency, because anyone can copy a real licence number into a fake ad. That is why the ✅ reply says to pay only through the JobSafe escrow link.

## Tests and accuracy

```powershell
pnpm test:bot
```

59 tests, offline. They use a local stand-in for the backend and for the Gemini and Claude APIs.

```powershell
pnpm eval:bot
```

Runs the 23 labelled ads against `pnpm demo:backend`. Add `--write` to save the result to [docs/ai-eval.md](../docs/ai-eval.md).
