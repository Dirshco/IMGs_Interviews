# IMG Interview Prep — deployment & approvals (prepared Dec 16, 2026; nothing deployed)

## What was built locally
- `server/app.js` — dependency-free Node 22+ backend: email/password accounts (scrypt),
  sessions, Postgres/Neon database (users, sessions, user progress/history, AI usage, analytics counters; SQLite fallback for local dev),
  tier-gated AI proxy (Anthropic key server-side only), Stripe Checkout subscriptions +
  customer portal + signed webhooks (webhook is the only writer of plan changes, BrainTrain pattern),
  aggregate-only analytics (`/api/event`, `/api/stats`: event name + day counts; no IP/user/answer stored).
- `index.html` — account/plan UI in Settings, login/register, upgrade buttons, progress sync,
  analytics hooks (page_view, analyse_start/success, upgrade_click, signup; honours Do Not Track).
  `PROXY_URL` is empty, so the live behaviour is unchanged (bring-your-own-key) until deployment.
- Repo cleanup prepared: `archive/` + `index.html.bak-*` moved to
  `~/workspace/imgs-interviews-local-archive/` (outside publishable tree); `.gitignore` added.

## Tiers (proposed — Nadir to approve pricing)
| Tier | Price | AI analyses/day | Notes |
|---|---|---|---|
| Guest | $0 | 2 (per IP) | no account |
| Free account | $0 | 5 | progress saved/synced |
| Starter | **$9.99/mo proposed** | 30 | |
| Premium | **$19.99/mo proposed** | 150 | |
Alternatives to consider: season pass (e.g. $29.99 one-time, Sep–Feb interview season) — IMGs may prefer
one-time over subscription; or BrainTrain-like $4.99/$9.99 (likely underpriced for interview season).
AI cost check: Haiku analysis ≈1.5–2.5k tokens ≈ well under $0.01/analysis, so margins are safe at these limits.

## Nadir must do / approve before launch
1. **Pricing**: approve Starter/Premium prices (or season-pass model).
2. **Stripe (CRF account)**: create products "IMG Interview Prep Starter/Premium" + monthly prices;
   copy price IDs; create webhook endpoint `https://<api-host>/api/stripe/webhook`
   (events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted);
   copy webhook secret. Enable Customer Portal. (Nothing created yet.)
3. **Anthropic**: provide API key for server env (entered in hosting dashboard, never in code/chat).
4. **Hosting + database**: DECIDED Dec 16, 2026 — free first: Render free + Neon Postgres
   (BrainTrain pattern). DB layer swapped to Postgres with SQLite local fallback; `render.yaml`
   (free plan, /health check) at repo root. Step-by-step: FREE-DEPLOYMENT-GUIDE.md.
   Free Render sleeps when idle (30–60s cold start); upgrade to Starter ~$7/mo later, no code change.
5. **Env vars** on host: see `server/.env.example`.
6. **Frontend switch**: set `PROXY_URL` in index.html to the deployed API URL, then approve git push.
7. **Git push**: approve pushing cleaned tree (archive/backups removed, server/ + docs added) to
   Dirshco/IMGs_Interviews. Exact commands in SUMMARY-REPORT.
8. **Legal/ops**: privacy policy + terms (accounts, payments, AI disclaimer), refund policy,
   password-reset email flow (not yet built — needs email provider approval), support email.
9. **TGRF announcement**: approve draft in TGRF-ANNOUNCEMENT-DRAFT.md before any send.

## Analytics
Built-in aggregate counters only (no third-party account needed). Measures daily counts of
page views, AI starts/successes, signups, upgrade clicks. No personal data, no cookies,
Do Not Track honoured. Optional later: Plausible/GoatCounter (needs account approval) — not required.
