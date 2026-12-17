# IMGs Interviews — IMG Interview Prep

Interview preparation tools for International Medical Graduates (IMGs) applying to
USA residency & fellowship programs. Built with insights from program directors,
supported by TGRF (Telegeriatric Research Fellowship) & the Combined Research Foundation.

**Live site:** https://dirshco.github.io/IMGs_Interviews/

## Files

| File | What it is |
|---|---|
| `index.html` | **The live app** — "IMG Interview Prep" flagship. Question bank (100+ questions by category & specialty), voice recording with speech-to-text, AI answer analysis, answer history, onboarding, and resource links (FREIDA / ECFMG / NRMP / ERAS / USMLE). Also includes the **PD Flashcards** (spaced repetition) and **Practice Scenarios** features merged in from PD Insider Pro v02. |
| `no_ai.html` | Free / offline tier — the full practice experience with **no AI and no API key required**: mock-interview mode, speech recognition, and progress stats. |
| `video.html` | "AI Behavioral Coach" — camera-based practice using MediaPipe face tracking for nonverbal / behavioral feedback. |
| `enhanced_video.html` | Enhanced variant of the video coach page. |

## Accounts, tiers & backend (new, not yet deployed)

`server/app.js` is a dependency-free Node backend (BrainTrain-style): email/password
accounts, SQLite database (users, sessions, saved progress/history, AI usage),
free + paid tiers with Stripe Checkout subscriptions and signed webhooks, a
tier-gated AI proxy (Anthropic key server-side only — no user key needed), and
aggregate-only, privacy-respecting analytics. Tiers: Guest 2 AI/day, Free account
5/day, Starter 30/day, Premium 150/day (pricing proposed in DEPLOYMENT.md, pending
approval). The frontend uses it once `PROXY_URL` in index.html is set to the deployed
API URL; until then the app behaves as before (bring-your-own-key fallback).
See DEPLOYMENT.md for setup and approvals. Old versions were moved out of the
publishable tree (archive/ and .bak files are no longer in this repo).

## AI feedback & API key

The AI answer analysis in `index.html` uses the Anthropic API
(model: `claude-haiku-4-5`). It runs entirely in the browser with a
**bring-your-own-key** model: each user pastes their own Anthropic API key
into Settings, and it is stored only in that browser's `localStorage`.
There is no backend and no shared key. If you don't have a key, use
`no_ai.html` instead — everything except AI scoring works there.



## Notes

- Everything is static, single-file HTML — no build step, no server.
- User data (history, API key, flashcard & bookmark progress) never leaves the device;
  it is kept in `localStorage`.
