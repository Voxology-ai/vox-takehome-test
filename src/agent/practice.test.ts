import { describe, expect, it } from 'vitest';
import {
  PRACTICE_DIRECTORY,
  SAMPLE_EXISTING_APPOINTMENTS,
  SAMPLE_PATIENT_CONTEXT,
} from './practice.js';

describe('candidate-owned practice fixtures', () => {
  it('defines exactly two locations and five providers', () => {
    expect(PRACTICE_DIRECTORY.locations).toHaveLength(2);
    expect(PRACTICE_DIRECTORY.providers).toHaveLength(5);
  });

  it('includes two deliberately ambiguous provider-name pairs', () => {
    const groups = PRACTICE_DIRECTORY.providers.reduce<Record<string, number>>(
      (counts, provider) => {
        if ('similarNameGroup' in provider) {
          counts[provider.similarNameGroup] = (counts[provider.similarNameGroup] ?? 0) + 1;
        }
        return counts;
      },
      {},
    );

    expect(groups).toEqual({ sarah: 2, priya: 2 });
  });

  it('keeps API-backed providers aligned with the protected sandbox names', () => {
    const apiNames = PRACTICE_DIRECTORY.providers
      .map((provider): string | null => provider.schedulingApiName)
      .filter((name) => name !== null);

    expect(apiNames).toEqual(['Dr. Sarah Miller', 'Dr. Alan Chen', 'Dr. Priya Natarajan']);
  });

  it('only references known providers and locations in sample records', () => {
    const providerIds = new Set(PRACTICE_DIRECTORY.providers.map((provider) => provider.id));
    const locationIds = new Set(PRACTICE_DIRECTORY.locations.map((location) => location.id));

    for (const patient of SAMPLE_PATIENT_CONTEXT) {
      for (const providerId of patient.previouslySeenProviderIds) {
        expect(providerIds.has(providerId)).toBe(true);
      }
    }

    for (const appointment of SAMPLE_EXISTING_APPOINTMENTS) {
      expect(providerIds.has(appointment.providerId)).toBe(true);
      expect(locationIds.has(appointment.locationId)).toBe(true);
    }
  });
});
