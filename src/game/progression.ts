// src/game/progression.ts
import { db } from '../config/firebase';
import { doc, runTransaction } from 'firebase/firestore';

function xpNeededForLevel(level: number): number {
  // example XP curve – adjust as needed
  return Math.max(100, level * 1000);
}

export async function rewardMission(userId: string, missionXpReward: number) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'users', userId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('User doc missing');

    const d = snap.data() as any;

    let level = Number(d.level ?? 1);
    let xp = Number(d.xp ?? 0) + missionXpReward;
    let xpToNext = Number(d.xpToNext ?? xpNeededForLevel(level));

    // Level-up loop
    while (xp >= xpToNext) {
      xp -= xpToNext;
      level += 1;
      xpToNext = xpNeededForLevel(level);
    }

    const dailyQuestsCompleted = Number(d.dailyQuestsCompleted ?? 0) + 1;
    const dailyQuestsTarget = Number(d.dailyQuestsTarget ?? 3);

    tx.update(ref, {
      level,
      xp,
      xpToNext,
      dailyQuestsCompleted,
      dailyQuestsTarget,
    });
  });
}
