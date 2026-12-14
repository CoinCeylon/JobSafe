# Demo video script

**Length:** about 3 minutes 20 seconds (the rules allow 2 to 4 minutes). **Language:** English, simple and slow.

Record the screen first, without talking. Record the voice after. Then cut out the waiting: each Cardano step takes about 20 to 60 seconds to confirm.

## Before you record

1. Start everything and add fresh payments:

   ```powershell
   docker compose up -d
   ```

   ```powershell
   pnpm seed
   ```

2. Screen at 1920×1080. Browser zoom 125%. Close other tabs and turn on Do Not Disturb.
3. Open Telegram Desktop with the JobSafe bot.
4. Use **two addresses of the same app**, so each tab keeps its own wallet and its own sign-in:

   | Tab | Address | Wallet in Lace |
   |---|---|---|
   | SLBFE officer | <http://localhost:5173/slbfe> | `JobSafe SLBFE (test)`, Cardano #1 |
   | Worker | <http://127.0.0.1:5173/verify/JOB-2026-001> | Lace Wallet #0, Cardano #0 |

   - SLBFE tab: **Sign in** → **Officer or agency** → **Lace** → sign the message. The sign-in lasts 8 hours. It ends if the backend restarts, unless `SESSION_SECRET` is set in `.env`.
   - Worker tab: **Sign in** → **I'm a worker** → **Lace**. The menu then shows **My payments**.
5. Make the payment for the refund scene: in the worker tab press **Pay fee safely**, tick **Test network only: use a deadline that has already passed**, and pay. Its **Get my money back** button is then ready in **My payments**.
6. **Never record** the recovery phrase, the Lace password, `.env` or the admin key.

Copy these two ads into Telegram when you need them.

Fake ad:

```
URGENT!! Dubai hotel jobs, no experience, visa in 3 days!
Salary 4500 AED. Pay Rs. 250,000 today by eZ Cash to 077 123 4567.
Agency: Lucky Star Travels. WhatsApp only.
```

Real ad:

```
Blue Lotus Overseas Employment (Pvt) Ltd
SLBFE licence JS-LIC-1001. Job order JOB-2026-001
Hotel Room Attendant, Qatar. Salary QAR 1800 per month.
```

## The script

| Time | On screen | Say |
|---|---|---|
| **0:00** Problem | The home page: the numbers at the bottom, then the sample ad at the top with its red **High risk** stamp | "This job ad is fake. In Sri Lanka, complaints against licensed foreign job agencies went from nineteen hundred in 2023 to almost thirty-five hundred in 2025. And SLBFE says most foreign job ads on social media are fake. Workers pay first, and some never leave. JobSafe is our answer." |
| **0:22** Fake ad | Send the fake ad to the bot. The "high risk" reply appears. Zoom in on the reasons | "Anyone can forward an ad to our Telegram bot, as text or a screenshot, in Sinhala, Tamil or English. AI reads the ad. But the AI does not decide. We check the official registry. This agency has no licence, so the answer is: high risk, do not pay." |
| **0:48** Real ad | Send the real ad. The "approved" reply. Click the link to the verify page. Type 250000 in **How much did they ask you to pay?** Change the language to සිං and back | "This one is real. The agency is licensed, and SLBFE signed this exact job: the country, the salary and the highest fee. The same page opens from a QR code on the poster, with no wallet and no app." |
| **1:10** Proof | Open **Advanced**. Click the transaction. Show Cardanoscan for 3 seconds | "Scammers already copy SLBFE's website. They can't copy this. The approval is a signature on Cardano, so you don't have to trust our website either." |
| **1:25** Pay safely | Home page, **How your money stays safe**, for 4 seconds. Then as the worker: **Pay fee safely**, confirm in Lace. The plane stands at **Fee locked** | "Now the fee. The worker does not hand it to the agency. It is locked in a contract." |
| **1:42** Visa and departure | SLBFE tab: show the sign-in page, then the officer desk, **Fee payments**: **Record visa issued**, then **Record departure**. Show the worker's page: the plane moves | "The officer signs in with a wallet. No password. When the visa is issued, the agency gets thirty percent. When the worker leaves the country, it gets the rest. Honest agencies get paid. Scammers get nothing." |
| **2:05** Refund | As the worker, on the payment past its deadline: **Get my money back**. Show **Money returned** | "And if the worker never leaves? After the deadline they press one button and take the money back. They don't ask the agency, and they don't ask us." |
| **2:25** Report | As the worker: **Report this agency anonymously**. The count becomes 1. Try again: "This payment has already sent its report" | "Many people are too afraid to complain. With Midnight, a worker can prove they really paid this agency without showing who they are. Not to the agency, not to SLBFE, not to us. One payment, one report. A second try is refused." |
| **2:50** Suspend | As SLBFE, **Licences**: **Suspend agency**. Refresh the verify page: red. Then **Activity log** for 3 seconds | "When SLBFE suspends an agency, every one of its ads turns red at once. And every decision is written down: who, when, and the proof on Cardano." |
| **3:02** Close | The README table "Target audience and sustainability", then the logo and the GitHub link | "Job seekers use it free. Agencies pay a small fee for a badge that scammers can't fake. We start with a few volunteer agencies, then one country with SLBFE. JobSafe. Check before you pay." |

## If Midnight is not ready on Preprod

Don't fake it. Show the test on the private Midnight network, and say so:

> "Anonymous reports run on Midnight. Here we show it on our own test network."

Or skip the scene, and say the same thing in one sentence over the report form.

## After recording

1. Add captions. Judges may watch without sound.
2. Check that no password, phrase or key is visible in any frame.
3. Upload to YouTube as **Unlisted**. Open the link in a private window to test it.
4. Put the link in the README in place of `VIDEO_LINK_HERE`, through a pull request, **before 12:00 noon**.

After the suspend scene, press **Lift suspension**, or the demo job will stay red for the judges.

## Live pitch (finale)

Use the same order, but skip the refund wait: have the pages open and the payments ready. Run this the same morning:

```powershell
pnpm e2e
```

Keep the video on a USB stick in case the internet fails.
