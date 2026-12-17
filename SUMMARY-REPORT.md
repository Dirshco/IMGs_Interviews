# IMG Interview Prep — summary report (Dec 16, 2026, local only)

All work is local in `~/workspace/imgs-interviews-merged/`. Backup of original:
`~/workspace/backups/imgs-interviews-merged-backup-2026-12-16/`.
Nothing deployed, pushed, sent, or spent; no accounts/products created; no real secrets in code.

## Done
1. **Backend (BrainTrain-style)** — `server/app.js`, dependency-free Node 22+:
   accounts (email/password, scrypt, sessions), SQLite DB (users, sessions,
   progress/history, AI usage, analytics counters, teams), tier-gated AI proxy
   (Anthropic key server-side only), Stripe Checkout subscriptions + customer
   portal + signed webhooks (webhook-only plan changes), aggregate analytics.
   Tiers: Guest 2 AI/day, Free 5, Starter 30, Premium 150.
   **Proposed pricing for approval: Starter $9.99/mo, Premium $19.99/mo**
   (alternatives in DEPLOYMENT.md).
2. **Frontend** — account/plan UI, upgrade buttons, progress+gamification sync to DB,
   BYOK kept only as fallback until `PROXY_URL` is set at deployment.
3. **Analytics** — aggregate daily event counts (page_view, analyse, signup,
   upgrade_click…), no personal data/cookies, Do Not Track honoured, no external account.
4. **Colorful + onboarding** — gradient theme, larger touch targets, focus outlines,
   reduced-motion support; updated 7-step skippable welcome tour (features, how to
   practice, free vs paid table, gamification), keyboard Esc/arrows, dialog semantics,
   "How It Works" replay retained.
5. **Gamification** — XP (answer 20+score bonus, flashcard 5, daily challenge 25,
   teammate feedback 10), 6 levels (Rising Star → Interview Champion), daily streaks,
   9 badges, XP progress bar, rotating daily challenge; localStorage + DB sync.
6. **Teams** — create/join by invite code or link (?team=CODE), max 8, leaderboard
   (XP/streak/badges), team XP challenge goal, privacy toggle (hide progress),
   partner feedback/questions feed (+10 XP), all DB-backed.
7. **Repo cleanup prepared** — archive/ + index.html.bak-* moved to
   `~/workspace/imgs-interviews-local-archive/`; .gitignore, README updated.
8. **TGRF announcement + rollout plan drafted** — TGRF-ANNOUNCEMENT-DRAFT.md (not sent).

## Tested locally
- Backend with mock Anthropic: register/login/me, data put/get, AI analyse with
  remaining-quota, free-limit 429, checkout 501 until configured, signed Stripe
  webhook upgrading free→premium, bad-login 401.
- Teams: create, join by code, leaderboard XP, privacy-off hides progress from
  teammates, feedback post/list.
- Gamification logic unit test: XP, streak, badges, level-up toasts.
- Frontend JS syntax check; index/no_ai/video/enhanced_video all serve 200 locally.
- Secret scan: no real keys.

## Approvals/decisions still needed from Nadir
1. Pricing: Starter $9.99 / Premium $19.99 monthly? Or season pass / other?
2. Hosting + DB + cost (Render starter+disk ~$7/mo vs free+Neon; see DEPLOYMENT.md).
3. Stripe CRF: create products/prices, webhook, customer portal (he does in dashboard).
4. Anthropic API key into hosting env vars (never chat/code).
5. Set PROXY_URL + approve git push (below).
6. Privacy policy/terms/refund policy; password-reset email provider.
7. Approve TGRF announcement draft + pilot group before sending.

## Exact git commands for his approval (run in a clone of Dirshco/IMGs_Interviews)
```bash
git rm -r --cached archive index.html.bak-before-flashcards index.html.bak-before-onboarding index.html.bak-before-specialties
# copy in: index.html README.md .gitignore DEPLOYMENT.md server/ (app.js, render.yaml, .env.example)
git add index.html README.md .gitignore DEPLOYMENT.md server
git commit -m "Accounts, tiers, AI proxy, analytics, onboarding, gamification, teams; clean archive"
git push origin main
```
Note: removing archive from the repo tip does not erase it from git history;
full history rewrite (filter-repo) only if he wants that.
