# IMG Interview Prep — free deployment guide (for Nadir)

Prepared Dec 16, 2026 after you chose **free options first**. Nothing is deployed yet.
Free stack, same pattern as BrainTrain: **Render free web service + Neon free Postgres**.
The frontend stays on GitHub Pages (free). You do every account/key step yourself;
I guide field by field. Never paste keys into chat — only into the Render/Stripe dashboards.

## Free-tier limits to expect
- **Render free sleeps** after ~15 minutes idle. First visit after sleep takes ~30–60 seconds
  (cold start), then it's fast. BrainTrain behaves the same way today.
- **Neon free**: 0.5 GB storage, compute sleeps when idle (wakes in ~1s). Plenty for launch.
- Paid upgrade path later: Render Starter (~$7/mo) removes sleep; no code change needed.

## Step 0 — Approve the git push (needed before Render can deploy)
Render deploys from GitHub, so the cleaned repo (new `server/`, `render.yaml`, docs;
archive/backups removed) must be pushed to Dirshco/IMGs_Interviews first.
Say "push it" and I'll run the exact commands in SUMMARY-REPORT.md and confirm the result.
Note: removing archive/ from the latest version does not erase it from git history.

## Step 1 — Neon database (~5 min, you)
Option A (recommended): reuse your BrainTrain Neon account, add a **separate database**
named `imgprep` so the apps never mix data. Option B: new Neon project "IMG Interview Prep".
1. Go to console.neon.tech, sign in (same account as BrainTrain).
2. Create database `imgprep` (or new project → database `imgprep`).
3. Copy the connection string (starts `postgresql://…?sslmode=require`). Keep it for Step 3.
   Do not send it to me.

## Step 2 — Stripe products in CRF Stripe (~10 min, you)
Pricing proposed, awaiting your approval: **Starter $9.99/mo, Premium $19.99/mo**.
1. dashboard.stripe.com (CRF account) → Product catalog → Add product
   "IMG Interview Prep Starter", recurring monthly $9.99. Copy its **Price ID** (`price_…`).
2. Repeat: "IMG Interview Prep Premium", $19.99/mo. Copy Price ID.
3. Settings → Billing → Customer portal → enable (lets users cancel/upgrade themselves).
4. Webhook comes in Step 4, after Render gives us the URL.
5. Developers → API keys → copy the **Secret key** (`sk_live_…`) for Step 3. Don't send it to me.

## Step 3 — Render service (~10 min, you, I guide)
1. dashboard.render.com → New → Blueprint → connect GitHub repo Dirshco/IMGs_Interviews.
   Render reads `render.yaml` (free plan, health check `/health`) automatically.
2. It will prompt for the secret env vars — enter them yourself:
   - `DATABASE_URL` = Neon connection string from Step 1
   - `ANTHROPIC_API_KEY` = your Anthropic key (console.anthropic.com → API keys)
   - `STRIPE_SECRET_KEY`, `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PREMIUM` from Step 2
   - `STRIPE_WEBHOOK_SECRET` = leave blank for now, fill in Step 4
3. Deploy. When live, Render shows the URL, e.g. `https://img-interview-prep-api.onrender.com`.
   Open `<that URL>/health` — should show `{"ok":true,"db":"postgres",…}`.

## Step 4 — Stripe webhook (~3 min, you)
1. Stripe dashboard → Developers → Webhooks → Add endpoint:
   URL `https://<render-url>/api/stripe/webhook`
   Events: `checkout.session.completed`, `customer.subscription.updated`,
   `customer.subscription.deleted`.
2. Copy the **Signing secret** (`whsec_…`) into Render → Environment →
   `STRIPE_WEBHOOK_SECRET` → Save (service redeploys automatically).

## Step 5 — Switch the frontend on (I do, with your approval)
I set `PROXY_URL` in index.html to the Render URL and push. From then on:
accounts, free/paid tiers, AI without user keys, teams, and gamification sync are live
at dirshco.github.io/IMGs_Interviews. Until this step, the live site is unchanged.

## Step 6 — Test together, then announce
Register a test account, run an AI analysis, upgrade with a real card and refund it in
Stripe, confirm the plan flips to Premium and back on cancel. Then approve the TGRF
announcement draft (TGRF-ANNOUNCEMENT-DRAFT.md) for a pilot group of fellows.

## Still open (not blocking free launch, decide before charging widely)
Privacy policy + terms + refund policy; password-reset email (needs an email provider);
support email address. Free tier can launch to fellows while these are drafted.
