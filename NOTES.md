# Submission notes

> Fill this in as part of your submission — it carries real evaluation weight.
> Bullet points are fine; honest beats polished. Delete the prompts as you go.

## TL;DR & demo

- Demo recording (happy path + non-scheduling route + failure recovery): **link here**
- State of the submission in two sentences:
- Anything about running it that differs from the README:

## Architecture & key decisions

<!-- How is your code organized, and why that way? Pick the 3–6 decisions that
     mattered (state handling, tool boundaries, prompt vs code responsibilities,
     date normalization, ...) and give the tradeoff you weighed for each. -->

## Conversation & failure design

<!-- What does the caller experience in each failure scenario? A table works well:
     scenario → what the agent says/does → why. -->

## Testing approach

<!-- Report passed/total by scenario category. What did you deliberately not test? -->

## Accuracy, latency, style & cost

### Configuration comparison

<!-- Compare at least two plausible configurations on the same representative cases.
     Examples: smaller router vs main model, one agent vs subagents, endpointing options,
     deterministic extraction vs an LLM call. Add rows or links to raw results as useful. -->

| Configuration | Accuracy | Latency | Style observations | Usage / estimated cost |
| ------------- | -------- | ------- | ------------------ | ---------------------- |
| A             |          |         |                    |                        |
| B             |          |         |                    |                        |

Chosen configuration and why it is the best balance:

### Final scorecard

- **Accuracy:** passed/total by routing, scheduling/policy, refill extraction, and failure handling
- **Latency:** sample size; end-of-utterance, LLM TTFT, TTS TTFB, tool timing, and end-to-first-audio p50/p95 where available
- **Style:** one transcript excerpt or demo timestamp showing a deliberate style tradeoff
- **Usage:** model calls and tokens, TTS characters/usage, STT duration, retries, and subagent handoffs per demo call
- **Cost estimate:** representative five-minute call, with pricing date, source, and assumptions

## AI tooling disclosure

<!-- Which tools (if any), where they helped, and how you verified their output.
     Using AI is fine; using it blindly is not. -->

## Time spent

<!-- Honest number, roughly broken down. When you stopped, what did you cut? -->

## Known gaps & what I'd ship next

<!-- Weaknesses you know about, and the next three things you'd do with more time. -->
