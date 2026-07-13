# Voxology take-home — Northwind Clinic voice agent

Build a phone front-desk agent for a medical clinic: a caller talks to it in real time,
it identifies them, finds real availability through a scheduling API, and books an
appointment — including when things go wrong.

This is deliberately close to the actual work at Voxology. You'll use the same
infrastructure we do (LiveKit + Deepgram + ElevenLabs, in TypeScript), against a
sandbox scheduling API we provide. We've already wired the audio plumbing so your time
goes into the part we want to see: **conversation design, tool orchestration, state,
failure handling, and tests** — not boilerplate.

- **Timebox:** 4–8 focused hours. Stop at 8 even if unfinished and write down what's
  next in `NOTES.md` — scope judgment is part of the evaluation.
- **Deadline:** within 7 days of receiving this. Need more time? Just ask.
- **Stack (fixed):** TypeScript, LiveKit Agents, Deepgram STT, ElevenLabs TTS. LLM
  provider is your choice (the starter uses LiveKit Inference so you don't need a
  fourth account).
- **Questions / account trouble:** email malik@voxology.ai — vendor signup friction is
  not part of the test; we'll help.

---

## How the pieces fit

```
caller (browser — LiveKit Agents Playground)
   │  WebRTC audio
   ▼
LiveKit Cloud room  (media relay only)
   │
   ▼
your agent worker — runs on YOUR machine  (npm run agent:dev)
   ├── Silero VAD (turn detection)
   ├── Deepgram STT          ← your DEEPGRAM_API_KEY
   ├── LLM via LiveKit Inference (or a provider you bring)
   ├── ElevenLabs TTS        ← your ELEVEN_API_KEY
   └── your tools → scheduling sandbox  http://localhost:8787  (npm run backend)
```

| Provided (don't modify)                                                                      | Yours to build                                                                           |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Scheduling sandbox: [`src/backend/`](src/backend/), contract in [`docs/API.md`](docs/API.md) | The conversation: prompt(s), call flow, state                                            |
| Shared contract types: [`src/shared/types.ts`](src/shared/types.ts)                          | Scheduling tools (verify / register / availability / book) with timeouts + error mapping |
| Working agent skeleton: [`src/agent/main.ts`](src/agent/main.ts) — greets, one example tool  | Failure recovery the caller actually hears                                               |
| Backend tests as patterns: [`src/backend/app.test.ts`](src/backend/app.test.ts)              | Your tests for scheduling/normalization/state logic                                      |
| Tooling: vitest, tsc, prettier, CI                                                           | Structured, call-scoped logging                                                          |
|                                                                                              | `NOTES.md` + a short demo recording                                                      |

Treat `src/backend/` and `src/shared/types.ts` as a third-party service: read them, run
them, don't change them. (Think you found a bug? Note it in `NOTES.md`.) Everything
under `src/agent/` is yours — restructure freely.

---

## The required call flow

1. **Greet** the caller and offer help.
2. **Identify:** collect full name and date of birth, read them back to confirm before
   verifying (`POST /patients/verify`). The API only accepts `YYYY-MM-DD` — callers say
   "July fourth, ninety" — normalizing that is your code's job, not the caller's.
3. **Not on file?** Re-check once (people mumble, STT garbles), then offer to register
   them as a new patient (`POST /patients`).
4. **Learn what they need:** map natural phrasing ("my yearly physical", "I've had a
   cough for a week") to the clinic's appointment types; explain the options if unclear.
5. **Offer real availability** from `GET /slots` — at most three options at a time,
   phrased like a human ("Tuesday July fourteenth at 9 AM with Dr. Sarah Miller").
   The caller can pick naturally: "the second one", "the 9 AM", "the one with
   Dr. Miller", "anything later?" — all must resolve to the right slot.
6. **Confirm before booking:** read back name, appointment type, day/time, provider,
   and get a yes.
7. **Book** (`POST /appointments`). Success → read the confirmation number clearly and
   wrap up politely.
8. **Recover from failures conversationally** — see the table below. Never dead air,
   never jargon, never a crash.

**Global rules:** availability comes only from the API — the agent must never invent
slots, providers, or times. Slot ids and ISO timestamps are never spoken. Off-topic
requests get a polite redirect. No medical advice.

## Failure scenarios your agent must handle

The sandbox produces these on purpose (details in [`docs/API.md`](docs/API.md)):

| Scenario                               | Trigger                                                        | Expected behavior (required)                                                        |
| -------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Slot taken between listing and booking | book the decoy slot — id ends `_full`, always last in the list | Apologize, re-fetch availability, offer alternatives; never re-offer the taken slot |
| No availability at all                 | ask for physical therapy                                       | Say so gracefully; offer another type or to pass a message — don't loop or stall    |
| Caller not on file                     | any unknown name/DOB                                           | One re-check, then offer registration                                               |
| Malformed data                         | spoken-style dates                                             | Normalize in code; the caller should never hear "validation error"                  |
| Backend down or slow                   | stop `npm run backend` mid-call and ask for slots              | Acknowledge the problem, suggest calling back; no crash, no endless silence         |

Bonus (not required): run the backend with `SIMULATE=degraded` (2.5 s delays + periodic
503s) and make the wait _feel_ handled — acknowledgments, retries, timeouts.

## Requirements checklist

**Required**

- [ ] The full call flow above works over live voice, end to end
- [ ] Deepgram STT and ElevenLabs TTS via your own API keys (LLM: your choice)
- [ ] Tools call the sandbox over HTTP with timeouts and error mapping — no stack
      traces or raw errors ever reach the caller's ears
- [ ] Conversation state is handled deliberately: what's been collected, what was
      offered, what "the second one" refers to
- [ ] All five failure scenarios above behave as described
- [ ] Automated tests for your scheduling / normalization / state logic — `npm test`
      passes, fast, no live vendor calls needed
- [ ] Structured logging: from logs alone we can reconstruct a call — what the caller
      wanted, which tools ran with what results, what failed
- [ ] `NOTES.md` filled in + demo recording (see Submission)

**Bonus — only after the core is solid** (a tight core beats a sprawling everything):

- Idempotent booking retries (the API honors `Idempotency-Key`)
- Degraded-mode polish: filler acknowledgments + bounded retries under `SIMULATE=degraded`
- Per-turn latency instrumentation (the session emits `metrics_collected` events)
- Transcript persistence with PII redaction
- TTS vendor fallback
- Transfer-to-human flow; or a real phone number via LiveKit SIP
- Docker setup; conversation-level eval harness

**Explicitly out of scope** — spend no time on: UI, auth, databases, deployment.

---

## Getting started

### Prerequisites

- Node.js ≥ 20 (tested on 22). macOS or Linux; on Windows use WSL2.
- Three free vendor accounts (~30–45 min including this repo's setup):

| Vendor        | Sign up                                              | Free tier (as of mid-2026 — check links)                                                                     |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| LiveKit Cloud | [cloud.livekit.io](https://cloud.livekit.io)         | Build plan, no card: ~1,000 agent-session min/mo + inference credits ([pricing](https://livekit.io/pricing)) |
| Deepgram      | [console.deepgram.com](https://console.deepgram.com) | $200 signup credit, no card ([pricing](https://deepgram.com/pricing))                                        |
| ElevenLabs    | [elevenlabs.io](https://elevenlabs.io)               | 10,000 credits/mo ≈ 10–20 min of TTS ([pricing](https://elevenlabs.io/pricing))                              |

**Cost reality check:** LiveKit and Deepgram allowances are far more than this exercise
needs. ElevenLabs is the tight one — the skeleton already uses the cheaper
`eleven_flash_v2_5` model, and you'll stay comfortably inside the free tier if you
develop logic against unit tests first and voice-test in short calls. If you do run
out, say so in `NOTES.md` — we don't penalize quota, and voice _quality_ is not
evaluated at all.

### Run it

```bash
npm install
cp .env.example .env.local        # then fill in your keys

# terminal 1 — scheduling sandbox
npm run backend
curl -s http://localhost:8787/health   # → {"status":"ok",...}

# terminal 2 — agent worker
npm run agent:dev
```

Then talk to it: open the **[LiveKit Agents Playground](https://agents-playground.livekit.io)**,
sign in, pick the same project your keys belong to, and Connect. The agent joins the
room and greets you. Try: _"What kinds of appointments do you offer?"_ — that's the
example tool working end to end. (The CLI has other modes too — `connect`, `console`:
`npx tsx src/agent/main.ts --help`.)

First `agent:dev` run is slower — the VAD model loads. If the playground connects but
the agent stays silent, check the agent terminal for vendor auth errors (a wrong
Deepgram/ElevenLabs key shows up there, not in the browser).

### Patients on file (fictional — never test with real personal data)

| Name         | Date of birth |
| ------------ | ------------- |
| Jane Doe     | 1985-02-14    |
| John Smith   | 1990-07-04    |
| Maria Garcia | 1978-11-30    |

Anyone else must be registered through the conversation.

### Useful commands

| Command                             | What                                     |
| ----------------------------------- | ---------------------------------------- |
| `npm run backend`                   | scheduling sandbox on :8787 (watch mode) |
| `npm run agent:dev`                 | agent worker, dev mode                   |
| `npm test` / `npm run test:watch`   | vitest                                   |
| `npm run typecheck`                 | `tsc --noEmit` (strict)                  |
| `npm run format`                    | prettier                                 |
| `SIMULATE=degraded npm run backend` | sandbox with delays + 503s               |

---

## Working rules

- **AI tools are allowed** — use them the way you would on the job. Two conditions:
  you must understand and be able to defend every line you submit (the review
  interview digs in; "the AI wrote it" is a failing answer), and you disclose in
  `NOTES.md` what you used and how you verified its output.
- **Git history matters.** Work in small, meaningful commits — we read them to see how
  you got there, not just where you landed.
- **Keep it private.** Don't publish the repo or your solution publicly.
- **Secrets stay out of the repo.** `.env.local` is already gitignored; a committed
  API key is an automatic red flag.

## How we evaluate

Roughly in this order of weight:

1. **It works** — the call flow and failure scenarios, live, plus your demo recording
2. **Conversation & failure design** — what the caller actually experiences, especially when things go wrong
3. **Code quality** — structure, clarity, sensible boundaries (could another engineer extend your tools and state?)
4. **Tests** — meaningful coverage of your logic, runnable offline
5. **Observability** — could we debug a bad call from your logs?
6. **Communication** — `NOTES.md`: decisions, tradeoffs, honesty about gaps

Not evaluated: voice aesthetics, absolute latency on free tiers, accent robustness,
LLM provider choice, UI polish. A submission that does _less, excellently_ beats one
that does everything shallowly.

After submission there's a ~60-minute review call: you'll demo it, we'll go through
your code and decisions together, and extend a scenario or two live.

## Submission

1. Push to a **private** GitHub repo and invite `malik@voxology.ai` (or send a zip —
   include the `.git` directory).
2. Fill in [`NOTES.md`](NOTES.md) — architecture, decisions, failure design, AI-tool
   disclosure, time spent, what you'd ship next.
3. Record a short demo (3–5 min, screen + audio — QuickTime/Loom is fine) showing
   **one happy-path booking** and **one failure recovery** (the `_full` decoy or the
   backend-down case). Link or include it.
4. Quick self-check: fresh clone, `npm install && npm test && npm run typecheck` all
   green; no secrets in history; README steps still work on your machine.

Good luck — build the agent you'd want to reach when you call a clinic. 🎙️
