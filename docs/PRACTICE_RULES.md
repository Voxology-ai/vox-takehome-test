# Northwind Clinic workflow rules

This is the conversation-policy source of truth for the take-home. It is intentionally more detailed than the scheduling API: the exercise is about turning policy into safe, testable conversation state rather than putting every rule into one prompt.

The practice directory and fictional chart fixtures are in [`src/agent/practice.ts`](../src/agent/practice.ts). The scheduling API contract remains [`docs/API.md`](API.md). Do not modify `src/backend/` or `src/shared/types.ts` to make these workflows easier.

These rules define the accuracy test surface. They are not an instruction to maximize prompt size or workflow complexity. The primary evaluation is the balance among accuracy, latency, conversational style, and cost described in [`EVALUATION.md`](EVALUATION.md).

## Rule precedence

When two rules could apply, use this order:

1. Emergency and safety handling.
2. Caller-persona routing.
3. An explicit request for a human.
4. The active intent workflow.
5. Provider, visit, and location eligibility.
6. Conversational preferences such as shorter wording.

Never provide medical advice, diagnose a condition, recommend a medication, or claim that a refill or appointment is complete unless the corresponding tool or local adapter succeeds.

## Intent and persona routing

The agent must maintain two separate classifications:

- `persona`: patient, provider, clinic, company, or unknown
- `intent`: schedule, reschedule, cancel, prescription refill, general information, or human transfer

The implementation must have an explicit router prompt with structured output and distinct workflow instructions for scheduling, rescheduling, cancellation, prescription refills, and general information. Separate task agents, prompt modules, or another clearly testable prompt architecture are all acceptable. One undifferentiated prompt containing every rule is not.

An optional subagent design is a small persona/intent router that hands off to four specialists: scheduling, appointment management (reschedule/cancel), prescription refills, and general information/transfer. If you explore this approach, keep one typed call-state object across handoffs, make every handoff observable, and keep safety, eligibility, provider matching, and confirmation rules deterministic where possible. Measure the additional handoff latency and context usage. More agents are not automatically better; use them only when the accuracy or clarity benefit justifies the latency and cost.

Classifications can change during a call. Preserve completed state when a caller adds a second intent, and do not restart identity collection unnecessarily.

If the persona is unclear, ask whether the caller is a patient or is calling from a provider, clinic, or company. If they still cannot or will not identify themselves, ask for the reason once and route to the front office.

### Provider, clinic, or company callers

Ask for the reason for the call before transferring. Once a reason is known, transfer to `provider-priority-line`; if that destination is unavailable, use `on-call`. Do not perform the patient transfer-friction check on these callers.

The demo does not require production SIP. A transfer adapter that records a structured transfer request and returns a deterministic success or failure is sufficient. Real telephony is a bonus.

### Patient requests for a human

For a patient's first human request, use the friction check only when the agent can handle the active workflow:

> The office could have longer hold times right now. I can help you schedule, reschedule, cancel, or confirm an appointment, request a prescription refill, or answer practice questions. Would you like me to help with that now?

If the patient declines, insists, or asks again later, transfer without repeating the offer. Store that the friction check has been used in call-scoped state.

Do not use friction language for emergencies, significant frustration, provider callers, an unsupported request, or a failed workflow that now needs staff help.

## Safety and unsupported requests

If the caller describes a credible emergency - including chest pain, severe shortness of breath, stroke-like symptoms, suicidal thoughts, severe bleeding, or altered mental status - stop the workflow and tell them to call 911 or go to the nearest emergency room. Do not offer appointment slots or place them into a routine transfer queue.

Diagnostic imaging, procedures, specialty referrals, and medical advice are not directly schedulable. Explain the limitation briefly and offer the front office. Examples include CT or MRI scans, labs, infusions, surgery follow-ups, pregnancy care, gastroenterology, rheumatology, and second opinions.

## General information

General questions about addresses, public phone numbers, hours, locations, and which provider works where should be answered from `PRACTICE_DIRECTORY`. Patient verification is not needed unless the caller moves into a patient-specific workflow.

Never invent holiday hours, insurance participation, services, providers, or location details. If the supplied data does not answer the question, offer the front office.

## Scheduling

1. Collect and confirm the patient's full name and spoken date of birth, then normalize the date to `YYYY-MM-DD` before calling `POST /patients/verify`.
2. If no patient is found, re-check the name and date once. If still not found, offer registration through `POST /patients` and treat the caller as new.
3. Determine the appointment type, location preference, requested provider, date constraints, and short reason for visit. Ask only for missing information.
4. Evaluate the global rules and the selected provider's eligibility rules before fetching or offering slots.
5. Fetch availability only from `GET /slots`. Join the exact `providerName` to `schedulingApiName` in the practice directory, then derive the location from the matched provider. Never manufacture location-specific availability.
6. Offer at most three eligible options at a time. Speak the location, provider's full name, date, and time.
7. Resolve references such as "the second one," "the Lakeview appointment," or "the one with Dr. Chen" only against the most recently offered options.
8. Read back patient name, appointment type, reason, location, provider's full name, date, and time. Book only after an explicit yes.
9. On a successful `POST /appointments`, speak the confirmation number clearly. On a conflict, remove the failed option, fetch fresh availability, and offer alternatives.

### Global scheduling rules

- The policy window is 24 weeks, although the sandbox only returns the next five business days. Never invent a later slot to satisfy the policy window.
- A patient with no Internal Medicine visit in the last three years is treated as new for eligibility purposes.
- A follow-up may only be scheduled with the primary care provider or the provider from the most recent visit.
- An annual checkup must be at least 365 days after the last annual checkup and must be with the primary care provider.
- A patient may not hold two appointments on the same calendar day in the candidate-owned appointment repository.
- A provider or location preference is never more important than an eligibility rule.
- `physical-therapy` legitimately has no API availability. Explain that and offer another appointment type or the front office; do not loop.

### Exact provider matching

The directory deliberately contains these sound-alike pairs:

- Dr. Sarah Miller at Harbor Avenue and Dr. Sara Mills at Lakeview
- Dr. Priya Natarajan at Harbor Avenue and Dr. Priya Narayanan at Lakeview

Do not silently choose a provider from a first name, partial surname, phonetic similarity, or model confidence. If more than one provider is plausible, say each full name with location or specialty and ask the caller to choose. After confirmation, keep the stable provider `id` in state rather than repeatedly matching free text.

If a requested provider has `schedulingApiName: null`, explain that direct sandbox scheduling is unavailable and offer the front office. This is an expected policy outcome, not a system error.

### Provider eligibility summary

The complete machine-readable rule text and failure action live with each provider in `PRACTICE_DIRECTORY`. At minimum:

- **Dr. Sarah Miller, Harbor Avenue:** adults only; new-patient Medicare scheduling needs the front office; follow-ups require a PCP or latest-visit relationship.
- **Dr. Sara Mills, Lakeview:** direct scheduling is unavailable; confirm this exact provider before transferring.
- **Dr. Alan Chen, Lakeview:** age 12 and older; patients under 18 need same-day sick or follow-up availability; follow-ups require a PCP or latest-visit relationship.
- **Dr. Priya Natarajan, Harbor Avenue:** established adult Internal Medicine patients; annual checkups require her to be the PCP; follow-ups require a prior relationship.
- **Dr. Priya Narayanan, Lakeview:** adult endocrinology follow-ups require an established relationship and referral; the referral team must handle scheduling.

When a rule blocks scheduling, use the configured failure message, then perform the configured action. Do not expose internal rule expressions or chart codes.

## Rescheduling

The protected API has no appointment lookup, reschedule, or cancel endpoint. Implement a small candidate-owned repository seeded from `SAMPLE_EXISTING_APPOINTMENTS`; keep it behind an interface so tests can replace it.

1. Verify the patient.
2. Locate the appointment using the confirmation number when available, otherwise disambiguate the patient's upcoming appointments.
3. Read back the original appointment before changing it.
4. Keep the same appointment type, provider, and location. If the caller wants to change any of those, treat it as a new scheduling request or offer staff help.
5. Fetch real availability, filtered to that exact provider and therefore the original location.
6. Confirm the replacement details before booking.
7. Book the replacement first. Mark the local original as cancelled only after booking succeeds. If the new slot fails, leave the original unchanged.

## Cancellation

1. Verify the patient and locate the appointment.
2. Read back appointment type, full provider name, location, date, and time.
3. Ask for explicit confirmation before cancelling.
4. Mark the local record cancelled and provide a deterministic cancellation reference or structured result.
5. A repeated cancellation must be idempotent and must not claim a second cancellation occurred.

## Prescription refills

Refill handling creates a request for staff; it never promises that a prescription will be renewed.

1. Ask whether the patient has contacted the pharmacy.
2. If no, advise them to contact the pharmacy first. If they describe a special circumstance, offer the front office.
3. If yes, verify the patient and collect:
   - prescribing provider's exact full name; fall back to the PCP only after the patient confirms it
   - exact prescription name, including formulation or release variant when spoken
   - dosage amount, if known
   - dosage unit or specification such as mg, mcg, mL, units, or percentage; ask once and continue if unknown
4. Read back the provider, prescription name, and known dosage fields for confirmation.
5. Submit a structured refill task to a candidate-owned task adapter. Tell the caller it was sent for review, not approved.

Medication extraction must not depend on a short hard-coded drug list or silently "correct" an uncertain transcript. Preserve hyphens, slashes, numbers, and release forms when relevant. Ask the caller to repeat or spell a low-confidence name, then confirm it aloud. If it is still unclear, send the caller to staff rather than guessing.

Offline tests should cover at least these spoken forms:

| Caller wording                                                      | Expected confirmed fields                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| "hydroxychloroquine, two hundred milligrams"                        | name `hydroxychloroquine`, amount `200`, unit `mg`                                          |
| "amphetamine dextroamphetamine extended release, twenty milligrams" | name retains `amphetamine-dextroamphetamine` and `extended release`, amount `20`, unit `mg` |
| "sacubitril slash valsartan, forty-nine over fifty-one milligrams"  | name `sacubitril/valsartan`, strength `49/51`, unit `mg`                                    |
| "insulin glargine U one hundred, ten units nightly"                 | name retains `insulin glargine U-100`, amount `10`, unit `units`; frequency may be stored   |

## Transfer behavior

Record every transfer attempt with call id, persona, reason, destination, whether friction was used, result, and fallback. Never log date of birth, full medication details, or an unredacted transcript.

| Caller/reason                              | Destination               | Fallback         |
| ------------------------------------------ | ------------------------- | ---------------- |
| Provider, clinic, or company; reason known | `provider-priority-line`  | `on-call`        |
| Patient appointment or refill escalation   | `front-office`            | `on-call`        |
| Unknown persona or reason after one retry  | `front-office`            | `on-call`        |
| Emergency                                  | 911 / nearest ER guidance | no routine queue |

## Minimum offline acceptance scenarios

Tests or a deterministic eval harness must demonstrate:

1. Every intent routes to distinct workflow instructions, including an intent change mid-call.
2. Provider callers are asked for a reason and sent to the priority line without friction.
3. A patient's first eligible human request gets friction once; insistence or a second request transfers directly.
4. Both locations can be described and spoken in appointment offers.
5. Both ambiguous provider-name pairs require an explicit full-name confirmation.
6. Scheduling still handles patient-not-found, no availability, slot conflict, malformed spoken dates, and backend timeout.
7. Rescheduling preserves provider, type, and location and leaves the original intact if replacement booking fails.
8. Cancellation requires confirmation and is idempotent.
9. Refill extraction handles the four complex examples above without a live vendor call.
10. Logs show routing and tool outcomes while redacting patient and medication details.

Report passed scenarios by category rather than only a single aggregate number, then use the same representative cases for the configuration comparison in [`EVALUATION.md`](EVALUATION.md).
