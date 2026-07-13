import type { AppointmentType, AppointmentTypeId, Patient, Slot } from '../shared/types.js';

export const CLINIC = {
  name: 'Northwind Clinic',
  timezone: 'America/Chicago',
  /** Fixed offset for simplicity; correct for Central Daylight Time (Mar–Nov). */
  utcOffset: '-05:00',
  hours: 'Monday through Friday, 8 AM to 5 PM Central',
  address: '4550 Harbor Avenue, Chicago, Illinois',
  phone: '(312) 555-0142',
};

export const APPOINTMENT_TYPES: AppointmentType[] = [
  {
    id: 'checkup',
    label: 'Annual checkup',
    description: 'Routine yearly physical or wellness exam',
    durationMinutes: 30,
  },
  {
    id: 'sick-visit',
    label: 'Sick visit',
    description: 'Visit for new symptoms or illness',
    durationMinutes: 30,
  },
  {
    id: 'follow-up',
    label: 'Follow-up',
    description: 'Follow-up on a previous visit, test results, or ongoing treatment',
    durationMinutes: 30,
  },
  {
    id: 'physical-therapy',
    label: 'Physical therapy',
    description: 'Session with a licensed physical therapist',
    durationMinutes: 45,
  },
];

/** Patients already on file. Anyone else must be registered via POST /patients. */
export const SEED_PATIENTS: Patient[] = [
  { patientId: 'pat_1001', firstName: 'Jane', lastName: 'Doe', dateOfBirth: '1985-02-14' },
  { patientId: 'pat_1002', firstName: 'John', lastName: 'Smith', dateOfBirth: '1990-07-04' },
  { patientId: 'pat_1003', firstName: 'Maria', lastName: 'Garcia', dateOfBirth: '1978-11-30' },
];

const PROVIDERS = ['Dr. Sarah Miller', 'Dr. Alan Chen', 'Dr. Priya Natarajan'];

const SLOT_TIMES: Record<AppointmentTypeId, string[]> = {
  checkup: ['09:00', '11:30', '14:00'],
  'sick-visit': ['08:30', '10:00', '13:30', '15:30'],
  'follow-up': ['09:30', '13:00', '16:00'],
  // No availability for the next two weeks — callers asking for PT must be
  // handled gracefully, not with an error.
  'physical-therapy': [],
};

/**
 * Case/accent/punctuation-insensitive form used to match patient names, so a
 * transcript like "maria garcía." still matches "Maria Garcia".
 */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The clinic-local calendar date (YYYY-MM-DD) for a given instant. */
function clinicDate(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC.timezone }).format(instant);
}

/**
 * Deterministically generates the open slots for an appointment type: the next
 * five business days starting tomorrow, clinic time. Same day + same type
 * always produce the same slot ids. `now` is injected so tests can pin the
 * clock.
 *
 * Sandbox behavior (documented in the README): the final slot of every list
 * looks available but is already taken — booking it always returns 409. Its id
 * ends in `_full`.
 */
export function generateSlots(type: AppointmentTypeId, now: Date): Slot[] {
  const times = SLOT_TIMES[type];
  const duration = APPOINTMENT_TYPES.find((t) => t.id === type)?.durationMinutes ?? 30;
  const slots: Slot[] = [];

  // Anchor at 12:00 UTC so stepping in 24h increments never lands on the wrong
  // side of a clinic-local midnight.
  const anchor = new Date(`${clinicDate(now)}T12:00:00Z`);
  let dayOffset = 0;
  let businessDays = 0;
  while (businessDays < 5) {
    dayOffset++;
    const day = new Date(anchor.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const dayOfWeek = day.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue; // clinic is closed on weekends

    const date = day.toISOString().slice(0, 10);
    times.forEach((time, i) => {
      slots.push({
        id: `slt_${type}_${date.replaceAll('-', '')}_${time.replace(':', '')}`,
        appointmentType: type,
        providerName: PROVIDERS[(businessDays + i) % PROVIDERS.length]!,
        startTime: `${date}T${time}:00${CLINIC.utcOffset}`,
        durationMinutes: duration,
      });
    });
    businessDays++;
  }

  const last = slots.at(-1);
  if (last) last.id += '_full';
  return slots;
}
