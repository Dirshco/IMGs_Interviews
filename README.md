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
| `archive/` | Superseded versions and experiments kept for reference (see below). Not part of the live app. |

## AI feedback & API key

The AI answer analysis in `index.html` uses the Anthropic API
(model: `claude-haiku-4-5`). It runs entirely in the browser with a
**bring-your-own-key** model: each user pastes their own Anthropic API key
into Settings, and it is stored only in that browser's `localStorage`.
There is no backend and no shared key. If you don't have a key, use
`no_ai.html` instead — everything except AI scoring works there.

## archive/

Earlier iterations and one-off experiments, preserved for history:

- `index0.html`, `index2.html`, `index3.html` — near-duplicate snapshots of the v11 flagship
- `index_video.html` — earlier variant of the video coach page
- `Interview_tips_app-v01.html`, `Interview_tips_app-v02.html` — "PD Insider Pro" line
  (v02's flashcards & scenarios now live inside `index.html`)
- `Interview tips from PD.html`, `Interview tips from PD2.html` — earliest PD-tips pages
- `deepseek_html_*.html`, `deepseek_css_*.css`, `Qwen_html_*.textClipping` — Play-store
  listing / feature-graphic experiments, plus the generated images
  (`pd-insider-pro-feature-1600x900.png`, `img.jpg`, `1779186470244.jpeg`)
- `Donor Dashboard _ SAPA.html` — unrelated dashboard, kept for reference
- `list.html` — old file listing page

## Notes

- Everything is static, single-file HTML — no build step, no server.
- User data (history, API key, flashcard & bookmark progress) never leaves the device;
  it is kept in `localStorage`.
