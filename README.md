# Voxology take-home — Northwind Clinic voice agent

Build a phone front-desk agent for a two-location medical practice. A caller talks to
it in real time; it identifies the caller and their intent, then schedules, reschedules,
cancels, takes a prescription-refill request, answers practice questions, or routes the
call to the right human — including when things go wrong.

This is deliberately close to the actual work at Voxology. You'll use the same
infrastructure we do (LiveKit + Deepgram + ElevenLabs, in TypeScript), against a
sandbox scheduling API we provide. We've already wired the audio plumbing so your time
goes into the part we want to see: how you balance **accuracy, latency, conversational
style, and cost** through conversation design, tool orchestration, state, and testing.

- **Scope:** this project is deliberately open-ended so we can evaluate judgment and
  original solutions. Stop when you have a solid submission and write down what you
  would do next in `NOTES.md`.
- **Deadline:** within 4 days of receiving this. Need more time? Just ask.
- **Stack (fixed):** TypeScript, LiveKit Agents, Deepgram STT, ElevenLabs TTS. LLM
  provider is your choice (the starter uses LiveKit Inference so you don't need a
  fourth account).
- **Questions / account trouble:** reply to our email thread — vendor signup friction is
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

| Provided                                                                                                 | Yours to build                                                                                     |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Scheduling sandbox: [`src/backend/`](src/backend/), contract in [`docs/API.md`](docs/API.md)             | An explicit caller-persona and intent router with distinct workflow instructions                   |
| Shared API types: [`src/shared/types.ts`](src/shared/types.ts)                                           | Scheduling tools (verify / register / availability / book) with timeouts and error mapping         |
| Five-provider, two-location directory and fixtures: [`src/agent/practice.ts`](src/agent/practice.ts)     | Appointment, refill-task, and transfer adapters behind testable interfaces                         |
| Detailed clinic policy: [`docs/PRACTICE_RULES.md`](docs/PRACTICE_RULES.md)                               | Provider/location eligibility, exact-name disambiguation, conversation state, and failure recovery |
| Evaluation brief: [`docs/EVALUATION.md`](docs/EVALUATION.md)                                             | A measured comparison of at least two plausible configurations                                     |
| Working agent skeleton: [`src/agent/main.ts`](src/agent/main.ts) — greets and has two read-only examples | Offline tests, structured call-scoped logging, `NOTES.md`, and a short demo recording              |
| Backend tests as patterns: [`src/backend/app.test.ts`](src/backend/app.test.ts)                          |                                                                                                    |

Treat `src/backend/` and `src/shared/types.ts` as a third-party service: read them, run
them, don't change them. (Think you found a bug? Note it in `NOTES.md`.) Everything
under `src/agent/` is yours — restructure freely. The observable behavior in
[`docs/PRACTICE_RULES.md`](docs/PRACTICE_RULES.md) is the policy source of truth.

---

## What this exercise measures

The workflows below create realistic pressure on four co-primary dimensions. We are not
looking for the largest implementation or the most expensive model.

| Dimension | What strong evidence looks like                                                                   |
| --------- | ------------------------------------------------------------------------------------------------- |
| Accuracy  | Correct routing, policy, extraction, grounding, confirmation, and failure behavior                |
| Latency   | Measured turn timing, sensible endpointing/timeouts, minimal serial work, and graceful real waits |
| Style     | Concise natural speech, interruption handling, proportional confirmation, and calm recovery       |
| Cost      | Measured usage, a current per-call estimate, and justified model/prompt/handoff choices           |

A severe miss in one dimension is not hidden by excellence in another. Compare at least
two plausible configurations on representative scenarios, choose one, and explain the
tradeoff with measurements. The required evidence format is in
[`docs/EVALUATION.md`](docs/EVALUATION.md).

---

## The required call flow

1. **Greet and screen for safety.** A credible emergency interrupts every routine flow:
   direct the caller to 911 or the nearest emergency room; do not schedule or queue a
   routine transfer.
2. **Determine caller persona:** patient, provider, clinic, company, or unknown. Ask if
   it is not clear from the call.
3. **Determine intent:** schedule, reschedule, cancel, prescription refill, general
   information, or human transfer. Support an intent change without discarding useful
   state.
4. **Dispatch to distinct workflow instructions.** Use an explicit structured router;
   a single prompt containing every rule does not meet this requirement.
5. **Collect only what that workflow needs,** confirm destructive or externally visible
   actions, and make every tool outcome conversational.
6. **Apply policy in code and state,** especially provider identity, location,
   appointment eligibility, one-time transfer friction, and refill confirmation.
7. **Recover without dead air, jargon, raw errors, or false promises.**

The intent-specific outcomes are:

- **Schedule:** verify or register the patient, determine type/location/provider,
  evaluate eligibility, offer no more than three real API slots, confirm all details,
  then book and speak the confirmation number.
- **Reschedule:** verify the patient, find a seeded local appointment, and keep its
  provider, appointment type, and location. Book the replacement before changing the
  original.
- **Cancel:** verify, find and read back the appointment, require an explicit yes, then
  cancel idempotently in the candidate-owned appointment repository.
- **Prescription refill:** first ask whether the pharmacy was contacted; then collect
  and confirm the exact provider, exact prescription name, and any known dose fields.
  Submit a staff-review task — never promise approval.
- **General information:** answer only from the supplied practice directory; do not
  verify a patient unless the conversation becomes patient-specific.
- **Human transfer:** provider/clinic/company callers give a reason and go to the
  dedicated priority line. A patient who can be helped gets one friction check; if they
  decline, insist, or ask again, transfer directly.

Availability comes only from the API — never invent slots, providers, locations, or
times. Slot ids and ISO timestamps are never spoken. Never give medical advice. The
complete rule order, provider eligibility, refill fields, transfer language, and
acceptance scenarios are in [`docs/PRACTICE_RULES.md`](docs/PRACTICE_RULES.md).

## Failure scenarios your agent must handle

The sandbox and supplied practice fixtures produce these on purpose (API details are in
[`docs/API.md`](docs/API.md)):

| Scenario                               | Trigger                                                        | Expected behavior (required)                                                        |
| -------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Slot taken between listing and booking | book the decoy slot — id ends `_full`, always last in the list | Apologize, re-fetch availability, offer alternatives; never re-offer the taken slot |
| No availability at all                 | ask for physical therapy                                       | Say so gracefully; offer another type or to pass a message — don't loop or stall    |
| Caller not on file                     | any unknown name/DOB                                           | One re-check, then offer registration                                               |
| Malformed data                         | spoken-style dates                                             | Normalize in code; the caller should never hear "validation error"                  |
| Backend down or slow                   | stop `npm run backend` mid-call and ask for slots              | Acknowledge the problem, suggest calling back; no crash, no endless silence         |
| Ambiguous provider                     | ask for "Sarah" or "Dr. Priya"                                 | Say the plausible full names plus location/specialty and require a choice           |
| Replacement booking fails              | reschedule into the `_full` decoy                              | Keep the original appointment unchanged and offer fresh options                     |
| Unclear prescription name              | use a complex or uncertain medication transcript               | Ask for repetition or spelling, confirm the exact name, and never guess             |

Bonus (not required): run the backend with `SIMULATE=degraded` (2.5 s delays + periodic
503s) and make the wait _feel_ handled — acknowledgments, retries, timeouts.

## Requirements checklist

**Required**

- [ ] The full call flow above works over live voice, end to end
- [ ] Deepgram STT and ElevenLabs TTS via your own API keys (LLM: your choice)
- [ ] An explicit structured persona/intent router selects distinct instructions for
      scheduling, rescheduling, cancellation, refills, and general information
- [ ] Provider/clinic/company callers are asked for a reason and routed to the dedicated
      priority line without patient friction
- [ ] Patient transfer friction is offered at most once; insistence or a second request
      transfers immediately
- [ ] Both locations are grounded from the directory and spoken in appointment offers
- [ ] Similar provider names require explicit full-name confirmation and stable ids in
      call state
- [ ] Reschedule/cancel behavior is implemented behind a candidate-owned repository and
      does not require changes to the protected API
- [ ] Prescription-refill extraction preserves complicated names, formulations, and
      strengths; submission means "sent for staff review," not "approved"
- [ ] Tools call the sandbox over HTTP with timeouts and error mapping — no stack
      traces or raw errors ever reach the caller's ears
- [ ] Conversation state is handled deliberately: what's been collected, what was
      offered, what "the second one" refers to, and whether friction was already used
- [ ] All failure scenarios above behave as described
- [ ] Automated tests cover routing, policy, scheduling, normalization, state,
      reschedule/cancel, and the complex refill examples — `npm test` passes fast with
      no live vendor calls
- [ ] Per-turn metrics capture end-of-utterance/transcription delay, LLM time to first
      token, TTS time to first byte, and tool durations where available
- [ ] Per-call usage captures model calls/tokens, TTS usage, STT duration, retries, and
      subagent handoffs sufficiently to estimate cost
- [ ] At least two plausible configurations are compared on accuracy, latency, style,
      and usage/cost; the final choice and tradeoff are documented in `NOTES.md`
- [ ] Structured logging: from logs alone we can reconstruct a call — what the caller
      wanted, which tools ran with what results, and what failed — without raw DOB,
      medication details, or unredacted transcripts
- [ ] `NOTES.md` filled in + demo recording (see Submission)

### Optional architecture: subagents

You may explore a small router that hands off to specialist subagents for scheduling,
appointment management (reschedule/cancel), prescription refills, and general
information/transfers. If you do, share one typed call-state object, log every handoff,
and keep safety, provider matching, eligibility, and confirmation rules deterministic
where possible. Every handoff can add model latency, repeated context, and token cost.
More agents are not automatically better; choose this only if its accuracy or clarity
benefit justifies that overhead, and show the tradeoff in your comparison.

**Bonus — only after the core is solid** (a tight core beats a sprawling everything):

- Idempotent booking retries (the API honors `Idempotency-Key`)
- Degraded-mode polish: filler acknowledgments + bounded retries under `SIMULATE=degraded`
- Transcript persistence with PII redaction
- TTS vendor fallback
- Real transfer via LiveKit SIP (the required demo may use a deterministic adapter)
- Docker setup; a larger conversation-level eval harness

**Explicitly out of scope** — spend no time on: UI, auth, databases, deployment, a live
EHR/pharmacy integration, a comprehensive drug database, or production telephony.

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
out, say so in `NOTES.md` — we don't penalize quota exhaustion. Synthetic-voice timbre
is not evaluated; conversational style and cost efficiency are.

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
room and greets you. Try: _"What kinds of appointments do you offer?"_ and _"Where is
your Lakeview office?"_ — the two read-only example tools work end to end. The workflow
tools and routing are yours to build. (The CLI has other modes too — `connect`,
`console`: `npx tsx src/agent/main.ts --help`.)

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

### Practice directory and workflow fixtures

The candidate-owned [`src/agent/practice.ts`](src/agent/practice.ts) defines exactly two
locations and five providers:

| Provider            | Location      | Direct API scheduling |
| ------------------- | ------------- | --------------------- |
| Dr. Sarah Miller    | Harbor Avenue | yes                   |
| Dr. Sara Mills      | Lakeview      | no — staff handoff    |
| Dr. Alan Chen       | Lakeview      | yes                   |
| Dr. Priya Natarajan | Harbor Avenue | yes                   |
| Dr. Priya Narayanan | Lakeview      | no — referral handoff |

The similar names are deliberate. The slot API returns only the three exact names
marked "yes" and does not include a location id. Join `Slot.providerName` to the exact
`schedulingApiName`, then use the provider's configured location. Never edit the
protected sandbox or relabel a real slot to make a requested provider/location appear.

The same file includes fictional chart context and two existing appointments for the
reschedule/cancel exercises. Put mutable behavior behind your own in-memory repository
or adapters so unit tests can reset state. Do not add new endpoints to `src/backend/`.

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

Accuracy, latency, conversational style, and cost are the four primary dimensions. We
look for a defensible balance, not a winner on one axis:

1. **Accuracy:** routed workflow success, policy correctness, exact provider/medication
   handling, grounded tool use, and safe failure behavior.
2. **Latency:** measured pipeline delays, responsiveness over representative turns,
   sensible timeouts, and avoidance of unnecessary serial model work.
3. **Conversational style:** concise spoken phrasing, pacing, interruption/correction
   handling, proportional confirmations, and graceful recovery.
4. **Cost:** measured usage, a transparent representative-call estimate, and model,
   prompt, retry, TTS, and handoff decisions that justify their expense.

Code quality, offline tests, observability, and written communication matter as evidence
that those results are real and maintainable. See [`docs/EVALUATION.md`](docs/EVALUATION.md)
for the comparison and reporting expectations.

We do not grade synthetic-voice aesthetics, transient home-network noise, UI polish, or
the choice of a particular LLM provider. We do grade how candidates measure those
constraints and respond to them. A submission that does less with a strong measured
balance beats one that implements everything shallowly.

After submission there's a ~60-minute review call: you'll demo it, we'll go through
your code and decisions together, and extend a scenario or two live.

## Submission

1. Push to a **private** GitHub repo and invite `malik@voxology.ai` (or send a zip —
   include the `.git` directory).
2. Fill in [`NOTES.md`](NOTES.md) — architecture, decisions, failure design, AI-tool
   disclosure, time spent, what you'd ship next, the two-configuration comparison, and
   an accuracy/latency/style/cost scorecard with assumptions.
3. Record a short demo (5–7 min, screen + audio — QuickTime/Loom is fine) showing a
   **location-aware happy-path booking**, **one non-scheduling route** (provider transfer
   or refill), and **one failure recovery** (the `_full` decoy or backend-down case).
   Show or include the corresponding latency/usage summary. Link or include it.
4. Quick self-check: fresh clone, `npm install && npm test && npm run typecheck` all
   green; no secrets in history; README steps still work on your machine.

Good luck — build the agent you'd want to reach when you call a clinic. 🎙️
