/**
 * Northwind Clinic scheduling sandbox.
 *
 * Treat this as a third-party service your agent integrates with: you can read
 * it and run it, but your submission should not modify it. All state is
 * in-memory — restarting the server clears bookings and registered patients.
 *
 * Deliberate behaviors your agent must cope with (see README):
 *   - every slot list ends with a decoy slot (id ends `_full`) that always 409s
 *   - physical-therapy has no availability
 *   - dateOfBirth must be exactly YYYY-MM-DD or you get a 400
 *   - baseline latency jitter; SIMULATE=degraded adds 2.5s delays and 503s
 */
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { APPOINTMENT_TYPES, CLINIC, SEED_PATIENTS, generateSlots, normalizeName } from './data.js';
import type { Booking, ErrorCode, Patient } from '../shared/types.js';

export interface AppOptions {
  /** Injected clock so tests can pin "today". */
  now?: () => Date;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const inTest = () => Boolean(process.env.VITEST);

const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateOfBirth must be formatted YYYY-MM-DD (e.g. 1990-07-04)')
  .refine((s) => !Number.isNaN(Date.parse(s)), 'dateOfBirth is not a real calendar date');

const verifySchema = z.object({
  fullName: z.string().trim().min(1, 'fullName is required'),
  dateOfBirth: dateOfBirthSchema,
});

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .refine(
      (n) => normalizeName(n).split(' ').length >= 2,
      'fullName must include first and last name',
    ),
  dateOfBirth: dateOfBirthSchema,
  phone: z.string().trim().optional(),
});

const bookSchema = z.object({
  slotId: z.string().min(1, 'slotId is required'),
  patientId: z.string().min(1, 'patientId is required'),
  reason: z.string().max(500).optional(),
});

export function createApp(options: AppOptions = {}): Hono {
  const now = options.now ?? (() => new Date());
  const app = new Hono();

  // ── in-memory state ──────────────────────────────────────────────────────
  const patients: Patient[] = [...SEED_PATIENTS];
  const bookingsBySlotId = new Map<string, Booking>();
  const bookingsByIdempotencyKey = new Map<string, Booking>();
  let confirmationCounter = 1042;
  let registeredPatientCounter = 2001;
  let degradedRequestCounter = 0;

  const fail = (
    c: Context,
    status: ContentfulStatusCode,
    code: ErrorCode,
    message: string,
    details?: unknown,
  ) => c.json({ error: { code, message, ...(details !== undefined ? { details } : {}) } }, status);

  // ── realism middleware: latency jitter + optional degraded mode ──────────
  app.use('*', async (c, next) => {
    if (!inTest()) {
      await sleep(120 + Math.floor(Math.random() * 200));
      const path = new URL(c.req.url).pathname;
      if (process.env.SIMULATE === 'degraded' && (path === '/slots' || path === '/appointments')) {
        degradedRequestCounter++;
        await sleep(2500);
        if (degradedRequestCounter % 4 === 0) {
          return fail(
            c,
            503,
            'SERVICE_UNAVAILABLE',
            'The scheduling system is temporarily unavailable. Please retry shortly.',
          );
        }
      }
    }
    await next();
  });

  // ── structured request log (one JSON line per request) ───────────────────
  app.use('*', async (c, next) => {
    const startedAt = Date.now();
    await next();
    if (!inTest()) {
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          src: 'scheduling-api',
          method: c.req.method,
          path: new URL(c.req.url).pathname,
          status: c.res.status,
          ms: Date.now() - startedAt,
        }),
      );
    }
  });

  const parseJsonBody = async (c: Context): Promise<unknown | null> => {
    try {
      return await c.req.json();
    } catch {
      return null;
    }
  };

  // ── routes ────────────────────────────────────────────────────────────────
  app.get('/health', (c) =>
    c.json({ status: 'ok', service: 'northwind-scheduling-api', time: now().toISOString() }),
  );

  app.get('/appointment-types', (c) => c.json({ appointmentTypes: APPOINTMENT_TYPES }));

  app.post('/patients/verify', async (c) => {
    const body = await parseJsonBody(c);
    if (body === null) return fail(c, 400, 'VALIDATION_ERROR', 'Request body must be valid JSON');
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid request',
        parsed.error.flatten().fieldErrors,
      );
    }
    const name = normalizeName(parsed.data.fullName);
    const match = patients.find(
      (p) =>
        normalizeName(`${p.firstName} ${p.lastName}`) === name &&
        p.dateOfBirth === parsed.data.dateOfBirth,
    );
    if (!match) {
      return fail(
        c,
        404,
        'PATIENT_NOT_FOUND',
        'No patient on file matches that name and date of birth.',
      );
    }
    return c.json({
      patientId: match.patientId,
      firstName: match.firstName,
      lastName: match.lastName,
    });
  });

  app.post('/patients', async (c) => {
    const body = await parseJsonBody(c);
    if (body === null) return fail(c, 400, 'VALIDATION_ERROR', 'Request body must be valid JSON');
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid request',
        parsed.error.flatten().fieldErrors,
      );
    }
    const name = normalizeName(parsed.data.fullName);
    const existing = patients.find(
      (p) =>
        normalizeName(`${p.firstName} ${p.lastName}`) === name &&
        p.dateOfBirth === parsed.data.dateOfBirth,
    );
    if (existing) {
      return c.json({
        patientId: existing.patientId,
        firstName: existing.firstName,
        lastName: existing.lastName,
        alreadyExisted: true,
      });
    }
    const rawParts = parsed.data.fullName.trim().split(/\s+/);
    const patient: Patient = {
      patientId: `pat_${registeredPatientCounter++}`,
      firstName: rawParts[0] ?? '',
      lastName: rawParts.slice(1).join(' '),
      dateOfBirth: parsed.data.dateOfBirth,
    };
    patients.push(patient);
    return c.json(patient, 201);
  });

  app.get('/slots', (c) => {
    const type = c.req.query('type');
    const known = APPOINTMENT_TYPES.find((t) => t.id === type);
    if (!known) {
      return fail(c, 400, 'UNKNOWN_APPOINTMENT_TYPE', `Unknown appointment type "${type ?? ''}".`, {
        supported: APPOINTMENT_TYPES.map((t) => t.id),
      });
    }
    const slots = generateSlots(known.id, now()).filter((s) => !bookingsBySlotId.has(s.id));
    return c.json({ appointmentType: known.id, timezone: CLINIC.timezone, slots });
  });

  app.post('/appointments', async (c) => {
    const body = await parseJsonBody(c);
    if (body === null) return fail(c, 400, 'VALIDATION_ERROR', 'Request body must be valid JSON');
    const parsed = bookSchema.safeParse(body);
    if (!parsed.success) {
      return fail(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid request',
        parsed.error.flatten().fieldErrors,
      );
    }

    const patient = patients.find((p) => p.patientId === parsed.data.patientId);
    if (!patient) {
      return fail(c, 404, 'UNKNOWN_PATIENT', 'No patient with that patientId is on file.');
    }

    const allSlots = APPOINTMENT_TYPES.flatMap((t) => generateSlots(t.id, now()));
    const slot = allSlots.find((s) => s.id === parsed.data.slotId);
    if (!slot) {
      return fail(
        c,
        404,
        'UNKNOWN_SLOT',
        'No such slot. Slot ids expire as days pass — fetch availability again.',
      );
    }

    // Idempotent replay: the same Idempotency-Key returns the original booking.
    const idempotencyKey = c.req.header('idempotency-key');
    if (idempotencyKey) {
      const prior = bookingsByIdempotencyKey.get(idempotencyKey);
      if (prior) return c.json(prior, 200);
    }

    if (slot.id.endsWith('_full') || bookingsBySlotId.has(slot.id)) {
      return fail(
        c,
        409,
        'SLOT_UNAVAILABLE',
        'That slot was just booked by another caller. Fetch availability again and offer an alternative.',
      );
    }

    const booking: Booking = {
      confirmationNumber: `NW-${confirmationCounter++}`,
      slot,
      patientId: patient.patientId,
      ...(parsed.data.reason ? { reason: parsed.data.reason } : {}),
      bookedAt: now().toISOString(),
    };
    bookingsBySlotId.set(slot.id, booking);
    if (idempotencyKey) bookingsByIdempotencyKey.set(idempotencyKey, booking);
    return c.json(booking, 201);
  });

  app.notFound((c) =>
    fail(
      c,
      404,
      'NOT_FOUND',
      `No such endpoint: ${c.req.method} ${new URL(c.req.url).pathname}. See docs/API.md.`,
    ),
  );

  app.onError((error, c) => {
    if (!inTest()) {
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          src: 'scheduling-api',
          level: 'error',
          msg: error.message,
        }),
      );
    }
    return fail(c, 500, 'INTERNAL_ERROR', 'Unexpected error in the scheduling sandbox.');
  });

  return app;
}
