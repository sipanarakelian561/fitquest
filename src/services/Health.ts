import { Platform } from 'react-native';
import type {
  QuantityTypeIdentifier,
} from '@kingstinct/react-native-healthkit';

// Detect Expo Go so we can completely avoid NitroModules there.
// We avoid importing expo-constants directly so this file works even if
// types or module resolution aren't set up for it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const expoGlobals: any = (globalThis as any).__expo;
const appOwnership: string | undefined = expoGlobals?.constants?.appOwnership;
const isExpoGo = appOwnership === 'expo';

// Lazy-load HealthKit so the app still runs even if NitroModules/native
// support isn't present (e.g. Expo Go or an old build).
let HealthKit: typeof import('@kingstinct/react-native-healthkit') | null = null;

async function getHealthKit() {
  // In Expo Go or non‑iOS, never even attempt to load the Nitro module.
  if (Platform.OS !== 'ios' || isExpoGo) return null;
  if (HealthKit) return HealthKit;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@kingstinct/react-native-healthkit');
    HealthKit = mod.default ?? mod;
    return HealthKit;
  } catch (e) {
    console.warn('HealthKit native module not available', e);
    return null;
  }
}

type HealthSummary = {
  calories: number;      // active energy burned (kcal)
  steps: number;         // step count
  heartRateAvg: number | null; // average bpm
};

const ACTIVE_ENERGY: QuantityTypeIdentifier =
  'HKQuantityTypeIdentifierActiveEnergyBurned';
const STEP_COUNT: QuantityTypeIdentifier = 'HKQuantityTypeIdentifierStepCount';
const HEART_RATE: QuantityTypeIdentifier = 'HKQuantityTypeIdentifierHeartRate';

function getTodayRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return { start, end: now };
}

export async function requestHealthPermissions(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;

  const hk = await getHealthKit();
  if (!hk) return false;

  const available = await hk.isHealthDataAvailableAsync();
  if (!available) return false;

  try {
    const granted = await hk.requestAuthorization({
      toRead: [ACTIVE_ENERGY, STEP_COUNT, HEART_RATE],
    });
    return granted;
  } catch (e) {
    console.warn('HealthKit authorization failed', e);
    return false;
  }
}

export async function getTodayHealthSummary(): Promise<HealthSummary> {
  if (Platform.OS !== 'ios') {
    return { calories: 0, steps: 0, heartRateAvg: null };
  }

  const hk = await getHealthKit();
  if (!hk) {
    return { calories: 0, steps: 0, heartRateAvg: null };
  }

  const { start, end } = getTodayRange();

  try {
    const [energySamples, stepSamples, heartRateSamples] = await Promise.all([
      hk.queryQuantitySamples(ACTIVE_ENERGY, {
        unit: 'kcal',
        filter: { startDate: start, endDate: end },
      }),
      hk.queryQuantitySamples(STEP_COUNT, {
        unit: 'count',
        filter: { startDate: start, endDate: end },
      }),
      hk.queryQuantitySamples(HEART_RATE, {
        unit: 'count/min',
        filter: { startDate: start, endDate: end },
      }),
    ]);

    const calories = energySamples.reduce(
      (sum, s) => sum + (s.quantity || 0),
      0,
    );
    const steps = stepSamples.reduce((sum, s) => sum + (s.quantity || 0), 0);

    const heartRateAvg =
      heartRateSamples.length > 0
        ? heartRateSamples.reduce((sum, s) => sum + (s.quantity || 0), 0) /
          heartRateSamples.length
        : null;

    return { calories, steps, heartRateAvg };
  } catch (e) {
    console.warn('HealthKit query failed', e);
    return { calories: 0, steps: 0, heartRateAvg: null };
  }
}


