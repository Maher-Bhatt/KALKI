# KALKI Roadmap — Foundation to Sustainable Product

**Updated:** 13 Dec 2026 (`v2.4.1`, branch `audit/optimize-and-harden` @ `fa919d6`)
**Task-by-Task Master Plan:** [`MASTER_ROADMAP.md`](MASTER_ROADMAP.md) (Waves 1–6: Backend, Desktop, Web, Security/CI, Hardware Soak & Growth)
**90-Day Turnaround Schedule:** [`PLAN_90_DAY_EXECUTION.md`](PLAN_90_DAY_EXECUTION.md) (14 Dec 2026 – 14 Mar 2027)
**Technical Specs:** [`PHASE_1_2_ENGINEERING_SPEC.md`](PHASE_1_2_ENGINEERING_SPEC.md) · **Growth & Positioning:** [`GROWTH_AND_POSITIONING_PLAYBOOK.md`](GROWTH_AND_POSITIONING_PLAYBOOK.md)

---

## Completed Foundations (`M1 – M7`, Nov–Dec 2026)

- [x] **M1 · Account isolation & chat sync:** Shared-PC chat owner isolation (`sync-owners.json`), delta sync (`summary`/`since`/`ids`), `replaceMessages` edit-and-resend, clean sign-out.
- [x] **M2 · Cloud portal (`getkalki.xyz`):** Next.js 16 + Clerk Production + Neon Postgres + Vercel rate limiting (`web/lib/rateLimit.ts`).
- [x] **M3 · Hosted Cloud AI proxy:** `/api/desktop/ai/{chat,transcribe,tts}` with Postgres daily quota enforcement.
- [x] **M4 · Backend modernization:** FastAPI + Uvicorn ASGI sidecar (`app/api_app.py`), `/ws/events`, `/ws/voice`, SQLite FTS5 (`app/search_fts.py`).
- [x] **M5 · Desktop app & Notch:** 12-tile Notch, music/lyrics/SMTC, Focus DND, Planner, Memory, Routines, Settings, Command Palette (`Ctrl+K`).
- [x] **M6 · Companion & Notch polish:** Sound governor, low-latency voice turn, Screen Guide pointer overlay, Bolt 2D rig. *(Physical multi-monitor / sleep soak still pending owner verification.)*
- [x] **M7 · Packaging & Billing launch (`v2.0` → `v2.4.1`):** NSIS/MSI/MSIX installers, Microsoft Store listing (`9P6HJPQZBGFQ`), Electron fuses, Razorpay subscriptions + HMAC webhooks + idempotent ledger + PDF receipts, plus `9b714cb` quota/Neon CPU hardening.

---

## Active 90-Day Turnaround (`14 Dec 2026 – 14 Mar 2027`)

> **Rule:** Strict **90-day feature freeze**. No new features unless required by a phase gate below.

| Phase | Dates | Focus | Exit Gate |
|---|---|---|---|
| **Day 0** | 14 Dec | Emergency triage | Live Groq/Gemini model check + clean Windows 11 smoke test |
| **Phase 1** | 14–27 Dec (W1–2) | Supply, cost & critical security | Working paid/capped AI models, Piper default TTS (`edge-tts` removed), Free caps `20/10` + `$0.005/day` cost cap, `KSEC-01` & `tool_policy.py` fixed, Windows CI green, Store-first download |
| **Phase 2** | 28 Dec – 17 Jan (W3–5) | Focus, activation & trust | Offline commands without sign-in, 3-step onboarding, privacy-safe funnel telemetry, bloat moved to Labs, domain scanner & Savage removed/gated, dynamic sidecar port + Neon replay guard, job-first homepage + 3 real clips |
| **Phase 3** | 18 Jan – 14 Feb (W6–9) | Reliability proof & campus beta | `≥95%` pass on 1,000 English/Hinglish commands, 50 student beta testers in Discord (`≥30` weekly actives, `D7 ≥ 20%`), idle RAM/CPU measured, staged rollouts (`20%`), OV cert vs Store-only decision |
| **Phase 4** | 15 Feb – 14 Mar (W10–13) | Growth & monetisation test | Store ASO, 30-day Reels/Shorts + 4 SEO pages, 10 creator outreach (`≥3` videos), `₹199` Pro + 50% student test, Reddit/LinkedIn + Product Hunt launch, `server.py` < 8k lines, Day-90 Go/No-Go review |

---

## Deferred Until After Day 90

- Optional user-passphrase E2EE for synced threads
- Ultra tier expansion (hidden until >5% of Pro users hit caps)
- macOS / mobile companion apps
- Third-party plugin/skills marketplace
