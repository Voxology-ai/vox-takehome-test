/**
 * Shared contract types for the Northwind Clinic scheduling API.
 *
 * Both the sandbox backend and your agent should import from this file so the
 * contract stays in one place. Full endpoint reference: docs/API.md.
 */

export type AppointmentTypeId = 'checkup' | 'sick-visit' | 'follow-up' | 'physical-therapy';

export interface AppointmentType {
  id: AppointmentTypeId;
  label: string;
  description: string;
  durationMinutes: number;
}

export interface Slot {
  id: string;
  appointmentType: AppointmentTypeId;
  providerName: string;
  /** ISO-8601 with the clinic's UTC offset, e.g. "2026-07-20T09:00:00-05:00" */
  startTime: string;
  durationMinutes: number;
}

export interface Patient {
  patientId: string;
  firstName: string;
  lastName: string;
  /** YYYY-MM-DD */
  dateOfBirth: string;
}

export interface VerifyPatientRequest {
  fullName: string;
  /** Must be YYYY-MM-DD — the API rejects spoken-style dates like "July 4th 1990". */
  dateOfBirth: string;
}

export interface RegisterPatientRequest {
  fullName: string;
  dateOfBirth: string;
  phone?: string;
}

export interface BookAppointmentRequest {
  slotId: string;
  patientId: string;
  reason?: string;
}

export interface Booking {
  confirmationNumber: string;
  slot: Slot;
  patientId: string;
  reason?: string;
  bookedAt: string;
}

export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  PATIENT_NOT_FOUND: 'PATIENT_NOT_FOUND',
  UNKNOWN_APPOINTMENT_TYPE: 'UNKNOWN_APPOINTMENT_TYPE',
  UNKNOWN_SLOT: 'UNKNOWN_SLOT',
  UNKNOWN_PATIENT: 'UNKNOWN_PATIENT',
  SLOT_UNAVAILABLE: 'SLOT_UNAVAILABLE',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

/** Every non-2xx response uses this envelope. */
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
}
