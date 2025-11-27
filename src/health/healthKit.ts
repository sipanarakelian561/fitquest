// src/health/healthKit.ts
import { Platform } from 'react-native';               // ⬅️ ADD THIS
import AppleHealthKit, {
  HealthKitPermissions,
  HealthInputOptions,
} from 'react-native-health';

import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

const PERMISSIONS: HealthKitPermissions = {
  permissions: {
    read: [
      AppleHealthKit.Constants.Permissions.StepCount,
      AppleHealthKit.Constants.Permissions.HeartRate,
      AppleHealthKit.Constants.Permissions.ActiveEnergyBurned,
    ],
    write: [],
  },
};

export function initHealthKitAndSync() {
  // Does NOTHING on Android / web
  if (Platform.OS !== 'ios') {
    console.log('HealthKit is iOS-only; skipping on', Platform.OS);
    return;
  }

  AppleHealthKit.initHealthKit(PERMISSIONS, (err: string) => {
    if (err) {
      console.log('Error initializing HealthKit: ', err);
      return;
    }

    console.log('HealthKit initialized');

    const options: HealthInputOptions = {
      date: new Date().toISOString(),
      includeManuallyAdded: false,
    };

    AppleHealthKit.getStepCount(options, async (callbackErr, results) => {
      if (callbackErr) {
        console.log('Error getting step count: ', callbackErr);
        return;
      }

      const steps = results?.value ?? 0;
      console.log('Steps today: ', steps);

      const user = auth.currentUser;
      if (!user) {
        console.log('No user logged in, not writing to Firestore');
        return;
      }

      const today = new Date().toISOString().slice(0, 10);

      await setDoc(
        doc(db, 'users', user.uid, 'healthMetrics', today),
        {
          date: today,
          steps,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      console.log('Synced steps to Firestore');
    });
  });
}
