/**
 * Tests for the provided scheduling sandbox. These also document the contract
 * — and the testing patterns (in-memory app, injected clock, no sockets) are a
 * decent template for testing your own scheduling logic.
 */
import { describe, expect, it } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from './app.js';
import { generateSlots } from './data.js';
import type { Booking, Slot } from '../shared/types.js';

// 2026-07-13 is a Monday; 10:00 in the clinic's timezone (America/Chicago).
const FROZEN_NOW = new Date('2026-07-13T15:00:00Z');
const newApp = () => createApp({ now: () => FROZEN_NOW });

const getJson = async (app: Hono, path: string) => {
  const res = await app.request(path);
  return { status: res.status, body: (await res.json()) as any };
};

const postJson = async (
  app: Hono,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) => {
  const res = await app.request(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  });
  return { status: res.status, body: (await res.json()) as any };
};

describe('slot generation', () => {
  it('produces the next five business days, skipping the weekend', () => {
    const slots = generateSlots('checkup', FROZEN_NOW);
    expect(slots).toHaveLength(15); // 3 times × 5 business days
    const days = [...new Set(slots.map((s: Slot) => s.startTime.slice(0, 10)))];
    expect(days).toEqual(['2026-07-14', '2026-07-15', '2026-07-16', '2026-07-17', '2026-07-20']);
  });

  it('is deterministic for a given day and marks the final slot as the 409 decoy', () => {
    const a = generateSlots('checkup', FROZEN_NOW);
    const b = generateSlots('checkup', FROZEN_NOW);
    expect(a).toEqual(b);
    expect(a[0]?.id).toBe('slt_checkup_20260714_0900');
    expect(a.at(-1)?.id).toMatch(/_full$/);
    expect(a.filter((s) => s.id.endsWith('_full'))).toHaveLength(1);
  });
});

describe('GET /health and /appointment-types', () => {
  it('reports healthy', async () => {
    const { status, body } = await getJson(newApp(), '/health');
    expect(status).toBe(200);
    expect(body.status).toBe('ok');
  });

  it('lists the four appointment types', async () => {
    const { status, body } = await getJson(newApp(), '/appointment-types');
    expect(status).toBe(200);
    expect(body.appointmentTypes.map((t: { id: string }) => t.id)).toEqual([
      'checkup',
      'sick-visit',
      'follow-up',
      'physical-therapy',
    ]);
  });
});

describe('POST /patients/verify', () => {
  it('matches a known patient, forgiving case and stray punctuation', async () => {
    const { status, body } = await postJson(newApp(), '/patients/verify', {
      fullName: '  JOHN   smith. ',
      dateOfBirth: '1990-07-04',
    });
    expect(status).toBe(200);
    expect(body.patientId).toBe('pat_1002');
  });

  it('404s when the date of birth does not match', async () => {
    const { status, body } = await postJson(newApp(), '/patients/verify', {
      fullName: 'John Smith',
      dateOfBirth: '1990-07-05',
    });
    expect(status).toBe(404);
    expect(body.error.code).toBe('PATIENT_NOT_FOUND');
  });

  it('rejects spoken-style dates with a hint about the expected format', async () => {
    const { status, body } = await postJson(newApp(), '/patients/verify', {
      fullName: 'John Smith',
      dateOfBirth: 'July 4th 1990',
    });
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toContain('YYYY-MM-DD');
  });
});

describe('POST /patients (registration)', () => {
  it('registers a new patient and can verify them afterwards', async () => {
    const app = newApp();
    const created = await postJson(app, '/patients', {
      fullName: 'Alex Rivera',
      dateOfBirth: '2001-09-09',
    });
    expect(created.status).toBe(201);
    expect(created.body.patientId).toMatch(/^pat_/);

    const verified = await postJson(app, '/patients/verify', {
      fullName: 'alex rivera',
      dateOfBirth: '2001-09-09',
    });
    expect(verified.status).toBe(200);
    expect(verified.body.patientId).toBe(created.body.patientId);
  });

  it('returns the existing record instead of duplicating', async () => {
    const app = newApp();
    const dup = await postJson(app, '/patients', {
      fullName: 'Jane Doe',
      dateOfBirth: '1985-02-14',
    });
    expect(dup.status).toBe(200);
    expect(dup.body.patientId).toBe('pat_1001');
    expect(dup.body.alreadyExisted).toBe(true);
  });
});

describe('GET /slots', () => {
  it('rejects unknown appointment types and lists the supported ones', async () => {
    const { status, body } = await getJson(newApp(), '/slots?type=dermatology');
    expect(status).toBe(400);
    expect(body.error.code).toBe('UNKNOWN_APPOINTMENT_TYPE');
    expect(body.error.details.supported).toContain('checkup');
  });

  it('has no physical therapy availability — agents must handle this gracefully', async () => {
    const { status, body } = await getJson(newApp(), '/slots?type=physical-therapy');
    expect(status).toBe(200);
    expect(body.slots).toEqual([]);
  });
});

describe('POST /appointments', () => {
  const johnSmith = 'pat_1002';
  const openSlot = 'slt_checkup_20260714_0900';

  it('books an open slot and removes it from availability', async () => {
    const app = newApp();
    const booked = await postJson(app, '/appointments', { slotId: openSlot, patientId: johnSmith });
    expect(booked.status).toBe(201);
    expect(booked.body.confirmationNumber).toMatch(/^NW-\d{4}$/);

    const { body } = await getJson(app, '/slots?type=checkup');
    expect(body.slots.map((s: Slot) => s.id)).not.toContain(openSlot);
  });

  it('409s when the slot was already booked by another caller', async () => {
    const app = newApp();
    await postJson(app, '/appointments', { slotId: openSlot, patientId: johnSmith });
    const again = await postJson(app, '/appointments', { slotId: openSlot, patientId: 'pat_1001' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('always 409s on the decoy slot that looks available', async () => {
    const app = newApp();
    const decoy = generateSlots('checkup', FROZEN_NOW).at(-1)!;
    const res = await postJson(app, '/appointments', { slotId: decoy.id, patientId: johnSmith });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('replays the original booking for a repeated Idempotency-Key', async () => {
    const app = newApp();
    const key = { 'idempotency-key': 'retry-abc-123' };
    const first = await postJson(
      app,
      '/appointments',
      { slotId: 'slt_checkup_20260714_1130', patientId: johnSmith },
      key,
    );
    expect(first.status).toBe(201);

    const replay = await postJson(
      app,
      '/appointments',
      { slotId: 'slt_checkup_20260714_1130', patientId: johnSmith },
      key,
    );
    expect(replay.status).toBe(200);
    expect((replay.body as Booking).confirmationNumber).toBe(first.body.confirmationNumber);
  });

  it('404s for unknown slots and unknown patients', async () => {
    const app = newApp();
    const badSlot = await postJson(app, '/appointments', {
      slotId: 'slt_nope',
      patientId: johnSmith,
    });
    expect(badSlot.status).toBe(404);
    expect(badSlot.body.error.code).toBe('UNKNOWN_SLOT');

    const badPatient = await postJson(app, '/appointments', {
      slotId: openSlot,
      patientId: 'pat_9999',
    });
    expect(badPatient.status).toBe(404);
    expect(badPatient.body.error.code).toBe('UNKNOWN_PATIENT');
  });
});

describe('unknown endpoints', () => {
  it('uses the standard error envelope', async () => {
    const { status, body } = await getJson(newApp(), '/nope');
    expect(status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
