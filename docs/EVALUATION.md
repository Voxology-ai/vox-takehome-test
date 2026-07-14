# Evaluation: balancing accuracy, latency, style, and cost

The clinic workflows are the test surface. The primary engineering question is how well the solution balances four competing qualities:

1. accuracy
2. latency
3. conversational style
4. cost

Do not optimize one dimension in isolation. A fast incorrect answer, an accurate but painfully slow call, a polished conversation that invents data, or an inexpensive agent that repeatedly transfers callers are all weak outcomes.

There is no required LLM provider or architecture. We care about the evidence behind the decisions.

## Required comparison

Compare at least two plausible configurations on a small, representative set of scenarios, then choose one for the final demo. This is not expected to be a large benchmark. A focused comparison is enough when the assumptions are clear.

Examples include:

- a smaller router model versus using the main conversation model for routing
- modular prompts in one agent versus specialist subagents
- conservative turn detection versus more aggressive endpointing
- deterministic extraction or policy code versus another LLM call
- a short confirmation strategy versus repeating every collected field

For each configuration, report:

| Evidence     | What to report                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Accuracy     | Passed scenarios / total, failures by category, and any manual transcript review                          |
| Latency      | Representative per-turn measurements and p50/p95 when the sample size supports them                       |
| Style        | Brief observations about clarity, interruptions, repetition, pacing, and recovery                         |
| Usage / cost | Model calls, input/output tokens, TTS characters or audio usage, STT audio duration, and cost assumptions |

Explain why the selected configuration is the best balance for this practice rather than simply the winner on one metric.

## Accuracy

Accuracy includes more than intent classification:

- persona and intent routing, including mid-call changes
- policy and state correctness across workflow handoffs
- exact provider disambiguation and prescription-name fidelity
- grounding every appointment, provider, location, and result in supplied data or a successful tool
- confirmation before booking, rescheduling, cancellation, refill submission, or transfer
- safe behavior for emergencies, unsupported requests, API failures, and ambiguous input

Use deterministic offline tests or an eval harness for the minimum scenarios in [`PRACTICE_RULES.md`](PRACTICE_RULES.md). Report results by scenario category so one easy category cannot hide failures in another. Live vendor calls must not be required by `npm test`.

## Latency

Measure the real pipeline rather than reporting a single end-to-end stopwatch number. The installed LiveKit Agents package emits session metrics that include end-of-utterance and transcription delay, LLM time to first token, and TTS time to first byte. Tool calls should have their own duration logs.

Capture enough data from the demo calls to show representative turns. Include, where available:

- end-of-utterance and transcription delay
- LLM time to first token and total model duration
- TTS time to first byte
- scheduling/tool duration and retries
- caller-finished-speaking to agent-first-audio latency, if instrumented

We do not grade transient home-network noise as an implementation failure. We do evaluate whether the candidate measured latency, found the dominant contributors, used sensible timeouts, avoided unnecessary serial model calls, and kept the caller informed during a genuine wait.

Do not hide latency with constant filler. An acknowledgment is useful before a slow operation; repetitive filler is a style and cost regression.

## Conversational style

Style means the behavior of the conversation, not the aesthetic quality of the selected synthetic voice.

A strong agent:

- sounds natural when spoken and generally asks one question at a time
- stays concise without becoming abrupt
- handles interruption and correction without fighting the caller
- confirms high-impact or ambiguous fields but does not repeat already-settled information
- explains failures in caller language rather than API or model language
- uses friction language once, respectfully, and then honors the caller's choice
- speaks dates, times, locations, provider names, medication names, and confirmation numbers clearly

Use the demo recording and a short transcript excerpt in `NOTES.md` to explain at least one style decision that affected accuracy, latency, or cost.

## Cost

Cost should be reasoned from measured usage, not from a claim that a model is "cheap." At minimum, summarize per demo call:

- LLM prompt, cached, and completion tokens when available
- TTS characters or provider-specific output usage
- STT audio duration or provider-specific input usage
- number of model calls, tool calls, retries, and subagent handoffs

Estimate the cost of a representative five-minute call using current vendor pricing at the time of submission. State the date, source, and assumptions in `NOTES.md`; vendor prices are intentionally not frozen in this repository.

Discuss the cost implications of prompt length, repeated context, retries, confirmations, filler speech, and specialist agents. A subagent is justified when its accuracy or maintainability benefit is worth the extra handoff latency and context usage.

## Supporting engineering quality

Code quality, tests, observability, and written communication still matter because they make the four primary dimensions credible. They are supporting evidence, not separate reasons to ignore caller outcomes.

Logs and reports must not expose full dates of birth, medication details, or unredacted transcripts. Aggregate usage and latency metrics should be safe to retain.
