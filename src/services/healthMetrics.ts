// src/services/healthMetrics.ts
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export type TodayHealthMetrics = {
  date: string;
  steps: number;
  updatedAt: string;
};

function getTodayId() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

export async function fetchTodayHealthFromFirestore(): Promise<TodayHealthMetrics | null> {
  const user = auth.currentUser;
  if (!user) {
    console.log('No user logged in; cannot read health metrics');
    return null;
  }

  const today = getTodayId();
  const ref = doc(db, 'users', user.uid, 'healthMetrics', today);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    console.log('No healthMetrics doc for today');
    return null;
  }

  return snap.data() as TodayHealthMetrics;
}
