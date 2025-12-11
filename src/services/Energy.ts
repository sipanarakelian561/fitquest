import { doc, getDoc, updateDoc, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';

const ENERGY_REGENERATION_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes in milliseconds
const ENERGY_PER_INTERVAL = 1;

/**
 * Regenerates energy based on time elapsed since last update
 * Energy regenerates 1 point every 10 minutes, capped at maxEnergy
 */
export async function regenerateEnergy(uid: string): Promise<number> {
  try {
    const userRef = doc(db, 'users', uid);
    
    return await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User document not found');
      }

      const data = userSnap.data();
      const currentEnergy = Number(data?.energy ?? 0);
      const maxEnergy = Number(data?.maxEnergy ?? 25);
      
      // Handle Firestore Timestamp or Date
      let lastEnergyUpdate: number;
      if (data?.lastEnergyUpdate) {
        if (typeof data.lastEnergyUpdate.toMillis === 'function') {
          lastEnergyUpdate = data.lastEnergyUpdate.toMillis();
        } else if (data.lastEnergyUpdate instanceof Date) {
          lastEnergyUpdate = data.lastEnergyUpdate.getTime();
        } else if (typeof data.lastEnergyUpdate === 'number') {
          lastEnergyUpdate = data.lastEnergyUpdate;
        } else {
          lastEnergyUpdate = Date.now();
        }
      } else {
        lastEnergyUpdate = Date.now();
      }

      // Calculate how many 10-minute intervals have passed
      const now = Date.now();
      const timeElapsed = now - lastEnergyUpdate;
      const intervalsPassed = Math.floor(timeElapsed / ENERGY_REGENERATION_INTERVAL_MS);

      if (intervalsPassed <= 0) {
        // No regeneration needed, return current energy
        return currentEnergy;
      }

      // Calculate new energy (capped at maxEnergy)
      const energyToAdd = intervalsPassed * ENERGY_PER_INTERVAL;
      const newEnergy = Math.min(maxEnergy, currentEnergy + energyToAdd);

      // Update energy and timestamp
      tx.update(userRef, {
        energy: newEnergy,
        lastEnergyUpdate: new Date(now),
      });

      return newEnergy;
    });
  } catch (error) {
    console.warn('[Energy] Failed to regenerate energy:', error);
    // Return current energy if regeneration fails
    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      return Number(snap.data()?.energy ?? 0);
    } catch {
      return 0;
    }
  }
}

/**
 * Initialize energy for a new user (sets initial values)
 */
export async function initializeEnergy(uid: string): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    
    if (!snap.exists()) {
      return;
    }

    const data = snap.data();
    
    // Only initialize if energy fields don't exist
    if (data?.energy === undefined || data?.lastEnergyUpdate === undefined) {
      await updateDoc(userRef, {
        energy: 25, // Start with full energy
        maxEnergy: 25,
        lastEnergyUpdate: new Date(),
      });
    }
  } catch (error) {
    console.warn('[Energy] Failed to initialize energy:', error);
  }
}

/**
 * Consume energy (returns true if successful, false if not enough energy)
 */
export async function consumeEnergy(
  uid: string,
  amount: number
): Promise<boolean> {
  try {
    const userRef = doc(db, 'users', uid);
    
    return await runTransaction(db, async (tx) => {
      // First regenerate energy based on time
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User document not found');
      }

      const data = userSnap.data();
      const currentEnergy = Number(data?.energy ?? 0);
      const maxEnergy = Number(data?.maxEnergy ?? 25);
      
      // Handle Firestore Timestamp or Date
      let lastEnergyUpdate: number;
      if (data?.lastEnergyUpdate) {
        if (typeof data.lastEnergyUpdate.toMillis === 'function') {
          lastEnergyUpdate = data.lastEnergyUpdate.toMillis();
        } else if (data.lastEnergyUpdate instanceof Date) {
          lastEnergyUpdate = data.lastEnergyUpdate.getTime();
        } else if (typeof data.lastEnergyUpdate === 'number') {
          lastEnergyUpdate = data.lastEnergyUpdate;
        } else {
          lastEnergyUpdate = Date.now();
        }
      } else {
        lastEnergyUpdate = Date.now();
      }

      // Regenerate energy first
      const now = Date.now();
      const timeElapsed = now - lastEnergyUpdate;
      const intervalsPassed = Math.floor(timeElapsed / ENERGY_REGENERATION_INTERVAL_MS);
      const energyToAdd = intervalsPassed * ENERGY_PER_INTERVAL;
      const regeneratedEnergy = Math.min(maxEnergy, currentEnergy + energyToAdd);

      // Check if user has enough energy after regeneration
      if (regeneratedEnergy < amount) {
        return false;
      }

      // Consume energy
      const newEnergy = regeneratedEnergy - amount;

      tx.update(userRef, {
        energy: newEnergy,
        lastEnergyUpdate: new Date(now),
      });

      return true;
    });
  } catch (error) {
    console.warn('[Energy] Failed to consume energy:', error);
    return false;
  }
}

