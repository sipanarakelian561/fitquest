import { Platform, NativeModules } from 'react-native';

type HealthSummary = {
  calories: number;            // active energy burned (kcal)
  steps: number;               // step count
  heartRateAvg: number | null; // average bpm
  distanceKm: number;          // walking + running distance (km)
};

export async function requestHealthPermissions(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;

  const NativeHealth: any = (NativeModules as any).HealthSummaryModule;
  if (!NativeHealth || typeof NativeHealth.requestPermissions !== 'function') {
    // Fallback: assume permissions were requested natively at launch.
    return true;
  }
  try {
    const granted = await NativeHealth.requestPermissions();
    return !!granted;
  } catch {
    return false;
  }
}

export async function getTodayHealthSummary(): Promise<HealthSummary> {
  if (Platform.OS !== 'ios') {
    return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
  }

  const NativeHealth: any = (NativeModules as any).HealthSummaryModule;
  if (!NativeHealth || typeof NativeHealth.getLatestSummary !== 'function') {
    return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
  }

  try {
    const cached = await NativeHealth.getLatestSummary();
    if (!cached || typeof cached !== 'object') {
      return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
    }

    const calories = Number((cached as any).calories ?? 0);
    const steps = Number((cached as any).steps ?? 0);
    const distanceKm = Number((cached as any).distanceKm ?? 0);

    return {
      calories: Number.isNaN(calories) ? 0 : calories,
      steps: Number.isNaN(steps) ? 0 : steps,
      heartRateAvg: null,
      distanceKm: Number.isNaN(distanceKm) ? 0 : distanceKm,
    };
  } catch {
    return { calories: 0, steps: 0, heartRateAvg: null, distanceKm: 0 };
  }
}


