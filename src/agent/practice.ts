import type { AppointmentTypeId } from '../shared/types.js';

/**
 * Candidate-owned practice data for the conversation layer.
 *
 * The scheduling sandbox deliberately stays small and third-party-like. This
 * file supplies the additional directory and workflow context needed by the
 * expanded take-home without changing that API contract. Candidates may
 * restructure or replace this file, but should preserve the observable rules
 * in docs/PRACTICE_RULES.md.
 */

export type PracticeIntent =
  | 'schedule'
  | 'reschedule'
  | 'cancel'
  | 'prescription-refill'
  | 'general-information'
  | 'human-transfer';

export type CallerPersona = 'patient' | 'provider' | 'clinic' | 'company' | 'unknown';

export type LocationId = 'harbor' | 'lakeview';

export type ProviderId =
  'sarah-miller' | 'sara-mills' | 'alan-chen' | 'priya-natarajan' | 'priya-narayanan';

export interface PracticeLocation {
  id: LocationId;
  name: string;
  address: string;
  phone: string;
  hours: string;
}

export interface ProviderEligibilityRule {
  appointmentTypes: readonly AppointmentTypeId[];
  requirement: string;
  failureMessage: string;
  failureAction: 'offer-alternative' | 'transfer-front-office';
}

export interface PracticeProvider {
  id: ProviderId;
  displayName: string;
  locationId: LocationId;
  specialty: string;
  /** Exact value returned by GET /slots, or null when direct scheduling is unavailable. */
  schedulingApiName: string | null;
  similarNameGroup?: 'sarah' | 'priya';
  appointmentTypes: readonly AppointmentTypeId[];
  eligibility: readonly ProviderEligibilityRule[];
}

export interface PracticeDirectory {
  name: string;
  timezone: string;
  schedulingWindowWeeks: number;
  locations: readonly PracticeLocation[];
  providers: readonly PracticeProvider[];
  transferTargets: {
    providerPriority: string;
    frontOffice: string;
    onCallFallback: string;
  };
}

export const PRACTICE_DIRECTORY = {
  name: 'Northwind Clinic',
  timezone: 'America/Chicago',
  schedulingWindowWeeks: 24,
  locations: [
    {
      id: 'harbor',
      name: 'Harbor Avenue',
      address: '4550 Harbor Avenue, Chicago, Illinois',
      phone: '(312) 555-0142',
      hours: 'Monday through Friday, 8 AM to 5 PM Central',
    },
    {
      id: 'lakeview',
      name: 'Lakeview',
      address: '1800 North Clark Street, Chicago, Illinois',
      phone: '(773) 555-0186',
      hours: 'Monday through Friday, 7:30 AM to 4:30 PM Central',
    },
  ],
  providers: [
    {
      id: 'sarah-miller',
      displayName: 'Dr. Sarah Miller',
      locationId: 'harbor',
      specialty: 'Internal Medicine',
      schedulingApiName: 'Dr. Sarah Miller',
      similarNameGroup: 'sarah',
      appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
      eligibility: [
        {
          appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
          requirement: 'Patient must be 18 or older.',
          failureMessage: 'Dr. Sarah Miller sees adult patients only.',
          failureAction: 'offer-alternative',
        },
        {
          appointmentTypes: ['checkup'],
          requirement: 'A new patient must not have Medicare for direct scheduling.',
          failureMessage:
            'The front office needs to help with a new-patient Medicare appointment for Dr. Sarah Miller.',
          failureAction: 'transfer-front-office',
        },
        {
          appointmentTypes: ['follow-up'],
          requirement:
            'Patient must have Sarah Miller as PCP or as the provider from the latest visit.',
          failureMessage:
            'A follow-up can only be booked with your primary care provider or the provider from your latest visit.',
          failureAction: 'offer-alternative',
        },
      ],
    },
    {
      id: 'sara-mills',
      displayName: 'Dr. Sara Mills',
      locationId: 'lakeview',
      specialty: 'Family Medicine',
      schedulingApiName: null,
      similarNameGroup: 'sarah',
      appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
      eligibility: [
        {
          appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
          requirement: 'Direct scheduling is not available in the sandbox.',
          failureMessage:
            'The Lakeview front office will need to help schedule with Dr. Sara Mills.',
          failureAction: 'transfer-front-office',
        },
      ],
    },
    {
      id: 'alan-chen',
      displayName: 'Dr. Alan Chen',
      locationId: 'lakeview',
      specialty: 'Family Medicine',
      schedulingApiName: 'Dr. Alan Chen',
      appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
      eligibility: [
        {
          appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
          requirement: 'Patient must be 12 or older.',
          failureMessage: 'Dr. Alan Chen sees patients age 12 and older.',
          failureAction: 'offer-alternative',
        },
        {
          appointmentTypes: ['sick-visit', 'follow-up'],
          requirement: 'Patients under 18 must be seen the same day.',
          failureMessage:
            'For a patient under 18, the front office must help if no same-day visit is available.',
          failureAction: 'transfer-front-office',
        },
        {
          appointmentTypes: ['follow-up'],
          requirement:
            'Patient must have Alan Chen as PCP or as the provider from the latest visit.',
          failureMessage:
            'A follow-up can only be booked with your primary care provider or the provider from your latest visit.',
          failureAction: 'offer-alternative',
        },
      ],
    },
    {
      id: 'priya-natarajan',
      displayName: 'Dr. Priya Natarajan',
      locationId: 'harbor',
      specialty: 'Internal Medicine',
      schedulingApiName: 'Dr. Priya Natarajan',
      similarNameGroup: 'priya',
      appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
      eligibility: [
        {
          appointmentTypes: ['checkup', 'sick-visit', 'follow-up'],
          requirement: 'Patient must be 18 or older and established with Internal Medicine.',
          failureMessage: 'Dr. Priya Natarajan sees established adult Internal Medicine patients.',
          failureAction: 'offer-alternative',
        },
        {
          appointmentTypes: ['checkup'],
          requirement: 'Patient must have Priya Natarajan as PCP.',
          failureMessage: 'Annual checkups must be booked with your primary care provider.',
          failureAction: 'offer-alternative',
        },
        {
          appointmentTypes: ['follow-up'],
          requirement: 'Patient must have previously seen Priya Natarajan.',
          failureMessage:
            'Dr. Priya Natarajan can only take follow-ups from patients she has previously seen.',
          failureAction: 'offer-alternative',
        },
      ],
    },
    {
      id: 'priya-narayanan',
      displayName: 'Dr. Priya Narayanan',
      locationId: 'lakeview',
      specialty: 'Endocrinology',
      schedulingApiName: null,
      similarNameGroup: 'priya',
      appointmentTypes: ['follow-up'],
      eligibility: [
        {
          appointmentTypes: ['follow-up'],
          requirement:
            'Patient must be 18 or older, have a referral, and be previously established.',
          failureMessage: 'The referral team must review appointments with Dr. Priya Narayanan.',
          failureAction: 'transfer-front-office',
        },
      ],
    },
  ],
  transferTargets: {
    providerPriority: 'provider-priority-line',
    frontOffice: 'front-office',
    onCallFallback: 'on-call',
  },
} as const satisfies PracticeDirectory;

export interface SamplePatientContext {
  patientId: string;
  primaryProviderId: ProviderId | null;
  mostRecentProviderId: ProviderId | null;
  previouslySeenProviderIds: readonly ProviderId[];
  lastInternalMedicineVisit: string | null;
  lastAnnualPhysical: string | null;
  coverage: 'commercial' | 'medicare';
}

/** Extra fictional chart context keyed to the three patients in the protected sandbox. */
export const SAMPLE_PATIENT_CONTEXT: readonly SamplePatientContext[] = [
  {
    patientId: 'pat_1001',
    primaryProviderId: 'sarah-miller',
    mostRecentProviderId: 'sarah-miller',
    previouslySeenProviderIds: ['sarah-miller'],
    lastInternalMedicineVisit: '2026-04-15',
    lastAnnualPhysical: '2025-08-20',
    coverage: 'commercial',
  },
  {
    patientId: 'pat_1002',
    primaryProviderId: 'alan-chen',
    mostRecentProviderId: 'alan-chen',
    previouslySeenProviderIds: ['alan-chen'],
    lastInternalMedicineVisit: '2026-02-03',
    lastAnnualPhysical: '2025-11-15',
    coverage: 'commercial',
  },
  {
    patientId: 'pat_1003',
    primaryProviderId: 'priya-natarajan',
    mostRecentProviderId: 'sarah-miller',
    previouslySeenProviderIds: ['priya-natarajan', 'sarah-miller'],
    lastInternalMedicineVisit: '2026-06-11',
    lastAnnualPhysical: '2024-12-01',
    coverage: 'medicare',
  },
];

export interface SampleExistingAppointment {
  appointmentId: string;
  confirmationNumber: string;
  patientId: string;
  appointmentType: AppointmentTypeId;
  providerId: ProviderId;
  locationId: LocationId;
  startTime: string;
  status: 'scheduled' | 'cancelled';
}

/**
 * Seed records for the reschedule/cancel exercises. The protected scheduling
 * API has no read, reschedule, or cancel endpoints, so candidates should put a
 * small repository abstraction around this fixture rather than alter the API.
 */
export const SAMPLE_EXISTING_APPOINTMENTS: readonly SampleExistingAppointment[] = [
  {
    appointmentId: 'appt_9001',
    confirmationNumber: 'NW-9001',
    patientId: 'pat_1001',
    appointmentType: 'checkup',
    providerId: 'sarah-miller',
    locationId: 'harbor',
    startTime: '2026-07-21T09:00:00-05:00',
    status: 'scheduled',
  },
  {
    appointmentId: 'appt_9002',
    confirmationNumber: 'NW-9002',
    patientId: 'pat_1002',
    appointmentType: 'follow-up',
    providerId: 'alan-chen',
    locationId: 'lakeview',
    startTime: '2026-07-22T13:00:00-05:00',
    status: 'scheduled',
  },
];
