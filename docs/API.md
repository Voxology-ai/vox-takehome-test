# Northwind Clinic scheduling API — contract reference

Base URL: `http://localhost:8787` (override with `SCHEDULING_API_URL` / `PORT`).

Treat this service as third-party: your agent integrates with it over HTTP, and your
submission should not modify it. All state is in-memory — restarting the backend clears
bookings and registered patients. Shared TypeScript types for every payload live in
[`src/shared/types.ts`](../src/shared/types.ts).

Every non-2xx response uses one envelope:

```json
{ "error": { "code": "SLOT_UNAVAILABLE", "message": "human-readable detail", "details": {} } }
```

Codes: `VALIDATION_ERROR`, `PATIENT_NOT_FOUND`, `UNKNOWN_APPOINTMENT_TYPE`, `UNKNOWN_SLOT`,
`UNKNOWN_PATIENT`, `SLOT_UNAVAILABLE`, `SERVICE_UNAVAILABLE`, `NOT_FOUND`, `INTERNAL_ERROR`.

---

## GET /health

```bash
curl -s http://localhost:8787/health
```

`200` → `{ "status": "ok", "service": "northwind-scheduling-api", "time": "..." }`

## GET /appointment-types

The clinic's catalog. Useful for grounding what the agent may offer.

```bash
curl -s http://localhost:8787/appointment-types
```

`200` → `{ "appointmentTypes": [{ "id": "checkup", "label": "Annual checkup", "description": "...", "durationMinutes": 30 }, ...] }`

Ids: `checkup`, `sick-visit`, `follow-up`, `physical-therapy`.

## POST /patients/verify

Looks up a patient by full name + date of birth. Name matching is forgiving about case,
accents, and stray punctuation; **`dateOfBirth` must be exactly `YYYY-MM-DD`** — spoken
forms like `"July 4th 1990"` are rejected with a `400`. Normalizing what the caller said
into this format is your agent's job.

```bash
curl -s -X POST http://localhost:8787/patients/verify \
  -H 'content-type: application/json' \
  -d '{"fullName": "John Smith", "dateOfBirth": "1990-07-04"}'
```

- `200` → `{ "patientId": "pat_1002", "firstName": "John", "lastName": "Smith" }`
- `404 PATIENT_NOT_FOUND` — no match on file
- `400 VALIDATION_ERROR` — malformed body or date

## POST /patients

Registers a new patient (or returns the existing record if name + DOB already match,
with `"alreadyExisted": true`).

```bash
curl -s -X POST http://localhost:8787/patients \
  -H 'content-type: application/json' \
  -d '{"fullName": "Alex Rivera", "dateOfBirth": "2001-09-09", "phone": "+1 312 555 0100"}'
```

- `201` → `{ "patientId": "pat_2001", "firstName": "Alex", "lastName": "Rivera", "dateOfBirth": "2001-09-09" }`
- `200` → existing record with `alreadyExisted: true`
- `400 VALIDATION_ERROR` — needs first + last name, valid `YYYY-MM-DD` date

## GET /slots?type=\<appointmentType\>

Open slots for the next five business days, clinic time (`America/Chicago`). Already-booked
slots disappear from this list. Slot ids are stable within a calendar day.

```bash
curl -s "http://localhost:8787/slots?type=checkup"
```

`200` →

```json
{
  "appointmentType": "checkup",
  "timezone": "America/Chicago",
  "slots": [
    {
      "id": "slt_checkup_20260714_0900",
      "appointmentType": "checkup",
      "providerName": "Dr. Sarah Miller",
      "startTime": "2026-07-14T09:00:00-05:00",
      "durationMinutes": 30
    }
  ]
}
```

- `400 UNKNOWN_APPOINTMENT_TYPE` — with `details.supported` listing valid ids
- `physical-therapy` legitimately returns `"slots": []` (no availability)

⚠️ **Sandbox behavior:** the final slot in every list _looks_ open but is already taken —
its id ends in `_full`, and booking it always returns `409`. This simulates the
stale-availability race every real scheduling system has.

## POST /appointments

Books a slot. Optionally idempotent: send an `Idempotency-Key` header and retries of the
same key return the original booking with `200` instead of double-booking.

```bash
curl -s -X POST http://localhost:8787/appointments \
  -H 'content-type: application/json' \
  -H 'idempotency-key: attempt-42' \
  -d '{"slotId": "slt_checkup_20260714_0900", "patientId": "pat_1002", "reason": "annual physical"}'
```

- `201` → `{ "confirmationNumber": "NW-1042", "slot": { ... }, "patientId": "pat_1002", "bookedAt": "..." }`
- `200` → idempotent replay of a previous booking (same confirmation number)
- `409 SLOT_UNAVAILABLE` — slot just taken (or the `_full` decoy). Re-fetch `/slots` and offer alternatives.
- `404 UNKNOWN_SLOT` / `404 UNKNOWN_PATIENT`
- `400 VALIDATION_ERROR`

---

## Simulated conditions

| Condition                                                       | When                                 | Purpose                           |
| --------------------------------------------------------------- | ------------------------------------ | --------------------------------- |
| 120–320 ms latency jitter                                       | every request                        | realistic network feel            |
| `_full` decoy slot → `409`                                      | always, one per slot list            | forces conflict recovery          |
| `physical-therapy` → empty list                                 | always                               | forces "no availability" handling |
| strict `YYYY-MM-DD` dates → `400`                               | always                               | forces spoken-date normalization  |
| +2.5 s latency and periodic `503` on `/slots` + `/appointments` | run backend with `SIMULATE=degraded` | optional resilience testing       |
