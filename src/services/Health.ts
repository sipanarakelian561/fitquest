import { Platform } from 'react-native';
import {
  requestAuthorization,
  queryStatisticsForQuantity,
  enableBackgroundDelivery,
  subscribeToChanges,
  UpdateFrequency,
  type QuantityTypeIdentifier,
  type SampleTypeIdentifier,
} from '@kingstinct/react-native-healthkit';

type HealthSummary = {
  calories: number; // active energy burned (kcal)
  steps: number; // step count
  heartRateAvg: number | null; // average bpm (not yet wired)
  distanceKm: number; // walking + running distance (km)
};

const READ_TYPES: QuantityTypeIdentifier[] = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
];

const BACKGROUND_TYPES: SampleTypeIdentifier[] = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
];

let backgroundConfigured = false;

async function configureBackgroundDelivery() {
  if (backgroundConfigured || Platform.OS !== 'ios') return;

  try {
    // Ask HealthKit to deliver updates in the background at a reasonable cadence.
    await Promise.all(
      BACKGROUND_TYPES.map((identifier) =>
        enableBackgroundDelivery(identifier, UpdateFrequency.hourly),
      ),
    );

    // Register lightweight observers so the JS side is woken when new samples arrive.
    BACKGROUND_TYPES.forEach((identifier) => {
      subscribeToChanges(identifier, () => {
        // We intentionally keep this callback cheap.
        // Screens will call getTodayHealthSummary() when foregrounded.
      });
    });

    backgroundConfigured = true;
  } catch (e) {
    console.warn('[Health] configureBackgroundDelivery failed', e);
  }
}

function getTodayRange() {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return { startDate: start, endDate: now };
}

export async function requestHealthPermissions(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;

  try {
    const granted = await requestAuthorization({
      toRead: READ_TYPES,
      toShare: [],
    });
    if (granted) {
      await configureBackgroundDelivery();
      return true;
    }
    return false;
  } catch (e) {
    console.warn('[Health] requestHealthPermissions failed', e);
    return false;
  }
}

export async function getTodayHealthSummary(): Promise<HealthSummary> {
  if (Platform.OS !== 'ios') {
    return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
  }

  const { startDate, endDate } = getTodayRange();

  try {
    const [stepsStats, caloriesStats, distanceStats] = await Promise.all([
      queryStatisticsForQuantity(
        'HKQuantityTypeIdentifierStepCount',
        ['cumulativeSum'],
        {
          unit: 'count',
          filter: { startDate, endDate },
        },
      ),
      queryStatisticsForQuantity(
        'HKQuantityTypeIdentifierActiveEnergyBurned',
        ['cumulativeSum'],
        {
          unit: 'kcal',
          filter: { startDate, endDate },
        },
      ),
      queryStatisticsForQuantity(
        'HKQuantityTypeIdentifierDistanceWalkingRunning',
        ['cumulativeSum'],
        {
          unit: 'm',
          filter: { startDate, endDate },
        },
      ),
    ]);

    const steps = Number(stepsStats.sumQuantity?.quantity ?? 0);
    const calories = Number(caloriesStats.sumQuantity?.quantity ?? 0);
    const distanceMeters = Number(distanceStats.sumQuantity?.quantity ?? 0);

    return {
      calories: Number.isNaN(calories) ? 0 : calories,
      steps: Number.isNaN(steps) ? 0 : steps,
      heartRateAvg: null,
      distanceKm: Number.isNaN(distanceMeters)
        ? 0
        : distanceMeters / 1000,
    };
  } catch (e) {
    console.warn('[Health] getTodayHealthSummary failed', e);
    return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
  }
}

