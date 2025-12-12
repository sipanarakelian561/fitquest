import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { getTodayHealthSummary, requestHealthPermissions } from '../services/Health';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../config/firebase';

interface QuestModalProps {
  visible: boolean;
  onClose: () => void;
  quests: { pushups: string; situps: string; squats: string; run: string };
  setQuests: React.Dispatch<
    React.SetStateAction<{ pushups: string; situps: string; squats: string; run: string }>
  >;
}

export default function QuestModal({ 
  visible,
  onClose,
  quests,
  setQuests,
}: QuestModalProps) {
  const [timeLeft, setTimeLeft] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [lastResetDateKey, setLastResetDateKey] = useState<string | null>(() => {
    // Initialize with today's date key to prevent immediate reset
    return new Date().toISOString().slice(0, 10);
  });
  const [fitnessGoal, setFitnessGoal] = useState<string>('General Fitness');
  const { user } = useAuth();

  // Load user's fitness goal and quest values from Firebase
  useEffect(() => {
    if (!user || !visible) return;
    (async () => {
      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const data = userSnap.data();
          setFitnessGoal(data?.fitnessGoal || 'General Fitness');
          
          // Check if quests need to be reset (date changed)
          const todayKey = new Date().toISOString().slice(0, 10);
          const lastReset = data?.questLastResetAt;
          const lastResetKey = lastReset ? new Date(lastReset).toISOString().slice(0, 10) : null;
          
          // If date has changed, reset quests
          if (lastResetKey !== todayKey) {
            const resetQuests = { pushups: '', situps: '', squats: '', run: '' };
            setQuests(resetQuests);
            setLastResetDateKey(todayKey);
            // Clear in Firebase
            await updateDoc(userRef, {
              dailyQuests: resetQuests,
              dailyQuestsCompleted: 0,
              questLastResetAt: new Date().toISOString(),
            });
          } else {
            // Load saved quest values from Firebase (same day, no reset needed)
            const savedQuests = data?.dailyQuests;
            if (savedQuests && typeof savedQuests === 'object') {
              // Always load quest values from Firebase, even if some are empty
              setQuests({
                pushups: savedQuests.pushups || '',
                situps: savedQuests.situps || '',
                squats: savedQuests.squats || '',
                run: savedQuests.run || '',
              });
            }
            
            // Update lastResetDateKey to prevent immediate reset
            if (lastResetKey) {
              setLastResetDateKey(lastResetKey);
            }
          }
        }
      } catch {
        // Ignore errors, use default
      }
    })();
  }, [user, visible, setQuests]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const secondsUntilMidnight = () => {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return Math.floor((midnight.getTime() - now.getTime()) / 1000);
  };

  // When the modal opens, sync the "run" quest with today's walking/running distance.
  useEffect(() => {
    if (!visible || !user) return;

    let cancelled = false;

    (async () => {
      const granted = await requestHealthPermissions();
      if (!granted || cancelled) return;

      const summary = await getTodayHealthSummary();
      if (cancelled) return;

      const dist = Math.max(0, summary.distanceKm || 0);
      setDistanceKm(dist);

      // Update run quest with HealthKit data, but preserve other quest values
      const goals = getQuestGoals();
      setQuests((prev) => {
        const updatedQuests = {
          ...prev,
          run: `${dist.toFixed(2)}/${goals.run}`,
        };
        // Save to Firebase
        saveQuestsToFirebase(updatedQuests);
        return updatedQuests;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, user, fitnessGoal]);

  useEffect(() => {
    setTimeLeft(secondsUntilMidnight());

    const interval = setInterval(() => {
      const remaining = secondsUntilMidnight();
      setTimeLeft(remaining);

      // Check if date has actually changed (only reset when we cross midnight)
      const todayKey = new Date().toISOString().slice(0, 10);
      if (lastResetDateKey !== null && lastResetDateKey !== todayKey) {
        // Daily reset logic – apply buff or penalty and reset quests.
        // Only reset if the date has actually changed, not just when timer hits 0
          const parseCount = (value: string, isRun = false) => {
            const raw = (value || '').split('/')[0] || '0';
            const n = isRun ? parseFloat(raw) : parseInt(raw, 10);
            return Number.isNaN(n) ? 0 : n;
          };

          const pushupsDone = parseCount(quests.pushups);
          const situpsDone = parseCount(quests.situps);
          const squatsDone = parseCount(quests.squats);
          const runDoneKm = parseCount(quests.run, true);

          // Get current goals (may vary by fitness type)
          const currentGoals = getQuestGoals();
          const pushupsGoal = typeof currentGoals.pushups === 'number' ? currentGoals.pushups : 50;
          const situpsGoal = typeof currentGoals.situps === 'number' ? currentGoals.situps : 50;
          const squatsGoal = typeof currentGoals.squats === 'number' ? currentGoals.squats : 50;
          const runGoalStr = typeof currentGoals.run === 'string' ? currentGoals.run : '5km';
          const runGoal = parseFloat(runGoalStr.replace(/[^0-9.]/g, '')) || 5;

          // Register max value (50) as completion for numeric goals
          // If user reaches 50, they've completed regardless of their specific goal
          const completedAll =
            (pushupsDone >= pushupsGoal || pushupsDone >= 50) &&
            (situpsDone >= situpsGoal || situpsDone >= 50) &&
            (squatsDone >= squatsGoal || squatsDone >= 50) &&
            runDoneKm >= runGoal;

          // Quest buff is always 1.1 (10% increase) when completed, only lasts 2 hours
          const questMultiplier = completedAll ? 1.1 : 1;

          if (user) {
            // Check previous multiplier and update (async)
            (async () => {
              try {
                const userRef = doc(db, 'users', user.uid);
                const userSnap = await getDoc(userRef);
                const prevMultiplier = userSnap.exists() ? (userSnap.data() as any)?.questBuffMultiplier : 1;
                
                // Only set buff if all quests are completed
                if (completedAll) {
                  await updateDoc(userRef, {
                    questBuffMultiplier: 1.1,
                    questBuffAppliedAt: new Date().toISOString(), // Store timestamp when buff is applied
                    questLastResetAt: new Date().toISOString(),
                    dailyQuestsCompleted: 0, // Reset at midnight
                    dailyQuestsTarget: 4, // 4 quests: pushups, situps, squats, run
                  });
                } else {
                  // Reset buff if not all completed
                  await updateDoc(userRef, {
                    questBuffMultiplier: 1,
                    questLastResetAt: new Date().toISOString(),
                    dailyQuestsCompleted: 0, // Reset at midnight
                    dailyQuestsTarget: 4, // 4 quests: pushups, situps, squats, run
                  });
                }
                
                // Send notification if quest was just completed
                if (completedAll && prevMultiplier !== 1.1) {
                  try {
                    const { status } = await Notifications.requestPermissionsAsync();
                    if (status === 'granted') {
                      await Notifications.scheduleNotificationAsync({
                        content: {
                          title: 'Daily Quest Completed! 🎯',
                          body: 'You completed all your daily quests! Your battle stats are boosted by 10% today!',
                        },
                        trigger: null,
                      });
                    }
                  } catch {
                    // Ignore notification errors
                  }
                }
              } catch {
                // Ignore errors
              }
            })();
          }

          if (!completedAll) {
            // In-app notice of penalty
            Alert.alert(
              'Quest Failed – Penalty Applied',
              'You did not complete your daily quest. Your battle damage and stats are reduced by 20% today.',
            );

            // Phone notification about penalty (local notification)
            (async () => {
              try {
                const { status } =
                  await Notifications.requestPermissionsAsync();
                if (status === 'granted') {
                  await Notifications.scheduleNotificationAsync({
                    content: {
                      title: 'Daily Quest Failed',
                      body:
                        'Your battle damage is reduced by 20% today. Complete tomorrow’s quest to restore your power!',
                    },
                    trigger: null, // send immediately
                  });
                }
              } catch {
                // Ignore notification errors
              }
            })();
          }

        setLastResetDateKey(todayKey);
        const resetQuests = { pushups: '', situps: '', squats: '', run: '' };
        setQuests(resetQuests);
        setTimeLeft(secondsUntilMidnight());
        
        // Clear quests in Firebase on reset
        if (user) {
          (async () => {
            try {
              const userRef = doc(db, 'users', user.uid);
              await updateDoc(userRef, {
                dailyQuests: resetQuests,
                dailyQuestsCompleted: 0,
              });
            } catch {
              // Ignore errors
            }
          })();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [quests, lastResetDateKey, user, fitnessGoal]);

  // Get quest goals based on fitness type, capped at 50
  const getQuestGoals = (): Record<string, number | string> => {
    const goals: Record<string, number | string> = {
      pushups: 50,
      situps: 50,
      squats: 50,
      run: '5km',
    };

    // Customize goals based on fitness type
    switch (fitnessGoal) {
      case 'Weight Loss':
        goals.pushups = 40;
        goals.situps = 40;
        goals.squats = 50;
        goals.run = '6km'; // More cardio focus
        break;
      case 'Muscle Gain':
        goals.pushups = 50;
        goals.situps = 50;
        goals.squats = 50;
        goals.run = '3km'; // Less cardio, more strength
        break;
      case 'Endurance Training':
        goals.pushups = 35;
        goals.situps = 35;
        goals.squats = 40;
        goals.run = '7km'; // Heavy cardio focus
        break;
      case 'Strength Training':
        goals.pushups = 50;
        goals.situps = 50;
        goals.squats = 50;
        goals.run = '2km'; // Minimal cardio, max strength
        break;
      case 'General Fitness':
      default:
        goals.pushups = 50;
        goals.situps = 50;
        goals.squats = 50;
        goals.run = '5km';
        break;
    }

    // Cap all numeric goals at 50
    if (typeof goals.pushups === 'number') goals.pushups = Math.min(50, goals.pushups);
    if (typeof goals.situps === 'number') goals.situps = Math.min(50, goals.situps);
    if (typeof goals.squats === 'number') goals.squats = Math.min(50, goals.squats);

    return goals;
  };

  const totalGoals = getQuestGoals();

  // Save quests to Firebase
  const saveQuestsToFirebase = async (updatedQuests: { pushups: string; situps: string; squats: string; run: string }) => {
    if (!user) return;
    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        dailyQuests: updatedQuests,
      });
    } catch {
      // Ignore errors
    }
  };

  const handleInput = (goal: string, text: string) => {
    const numeric = text.replace(/[^0-9]/g, '');
    let value = parseInt(numeric || '0', 10);
    
    // Cap numeric values at 50
    if (goal !== 'run' && value > 50) {
      value = 50;
    }
    
    const formatted =
      goal === 'run'
        ? `${numeric || 0}/${totalGoals[goal]}`
        : `${value}/${totalGoals[goal]}`;
    const updatedQuests = { ...quests, [goal]: formatted };
    setQuests(updatedQuests);
    
    // Save to Firebase
    saveQuestsToFirebase(updatedQuests);
  };

  // Helper to increment/decrement pushups, situps, squats with small buttons
  // Check if all quests are completed and apply buff immediately
  useEffect(() => {
    if (!user || !visible) return;

    const checkAndApplyQuestCompletion = async () => {
      const parseCount = (value: string, isRun = false) => {
        const raw = (value || '').split('/')[0] || '0';
        const n = isRun ? parseFloat(raw) : parseInt(raw, 10);
        return Number.isNaN(n) ? 0 : n;
      };

      const pushupsDone = parseCount(quests.pushups);
      const situpsDone = parseCount(quests.situps);
      const squatsDone = parseCount(quests.squats);
      const runDoneKm = parseCount(quests.run, true);

      const currentGoals = getQuestGoals();
      const pushupsGoal = typeof currentGoals.pushups === 'number' ? currentGoals.pushups : 50;
      const situpsGoal = typeof currentGoals.situps === 'number' ? currentGoals.situps : 50;
      const squatsGoal = typeof currentGoals.squats === 'number' ? currentGoals.squats : 50;
      const runGoalStr = typeof currentGoals.run === 'string' ? currentGoals.run : '5km';
      const runGoal = parseFloat(runGoalStr.replace(/[^0-9.]/g, '')) || 5;

      const completedAll =
        (pushupsDone >= pushupsGoal || pushupsDone >= 50) &&
        (situpsDone >= situpsGoal || situpsDone >= 50) &&
        (squatsDone >= squatsGoal || squatsDone >= 50) &&
        runDoneKm >= runGoal;

      // Calculate how many quests are completed (0-4)
      let questsCompleted = 0;
      if (pushupsDone >= pushupsGoal || pushupsDone >= 50) questsCompleted++;
      if (situpsDone >= situpsGoal || situpsDone >= 50) questsCompleted++;
      if (squatsDone >= squatsGoal || squatsDone >= 50) questsCompleted++;
      if (runDoneKm >= runGoal) questsCompleted++;

      if (completedAll) {
        try {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userRef);
          const currentMultiplier = userSnap.exists() ? (userSnap.data() as any)?.questBuffMultiplier : 1;
          
          // Check if buff has expired (2 hours = 7200000 ms)
          const buffAppliedAt = userSnap.exists() ? (userSnap.data() as any)?.questBuffAppliedAt : null;
          const now = Date.now();
          const twoHoursInMs = 2 * 60 * 60 * 1000;
          const buffExpired = buffAppliedAt && (now - new Date(buffAppliedAt).getTime()) > twoHoursInMs;
          
          // Only update if not already at 1.1 or if buff has expired (to avoid unnecessary updates)
          if (currentMultiplier !== 1.1 || buffExpired) {
            await updateDoc(userRef, {
              questBuffMultiplier: 1.1,
              questBuffAppliedAt: new Date().toISOString(), // Store timestamp when buff is applied
              dailyQuestsCompleted: questsCompleted,
              dailyQuestsTarget: 4, // 4 quests: pushups, situps, squats, run
            });
          } else {
            // Still update the completion count even if multiplier is already set
            await updateDoc(userRef, {
              dailyQuestsCompleted: questsCompleted,
              dailyQuestsTarget: 4,
            });
          }
        } catch {
          // Ignore errors
        }
      } else {
        // Update completion count even if not all completed
        try {
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, {
            dailyQuestsCompleted: questsCompleted,
            dailyQuestsTarget: 4,
          });
        } catch {
          // Ignore errors
        }
      }
    };

    // Debounce the check to avoid too many updates
    const timeoutId = setTimeout(() => {
      checkAndApplyQuestCompletion();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [quests, user, visible, fitnessGoal]);

  const adjustCount = (goal: 'pushups' | 'situps' | 'squats', delta: number) => {
    const currentRaw = (quests[goal] || '').split('/')[0] || '0';
    const current = parseInt(currentRaw.replace(/[^0-9]/g, ''), 10);
    const safeCurrent = Number.isNaN(current) ? 0 : current;
    const next = Math.max(0, Math.min(50, safeCurrent + delta)); // Cap at 50
    const formatted = `${next}/${totalGoals[goal]}`;
    const updatedQuests = { ...quests, [goal]: formatted };
    setQuests(updatedQuests);
    
    // Save to Firebase
    saveQuestsToFirebase(updatedQuests);
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>❗ Quest Info</Text>
          <Text style={styles.modalSubtitle}>
            Daily Quest: Train to Become Formidable
          </Text>

          <Text style={styles.goalsHeader}>Goals</Text>

          {['Pushups', 'Situps', 'Squats', 'Run'].map((goal, index) => {
            const key = goal.toLowerCase();
            return (
              <View key={index} style={styles.goalRow}>
                <Text style={styles.goalLabel}>{goal}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <TextInput
                    style={styles.goalInput}
                    keyboardType="numeric"
                    placeholder={`0 / ${totalGoals[key]}`}
                    placeholderTextColor={palette.textSecondary}
                    value={quests[key]}
                    onChangeText={(text) => handleInput(key, text)}
                  />
                  {key !== 'run' && (
                    <View style={styles.incrementRow}>
                      <TouchableOpacity
                        style={styles.incrementButton}
                        onPress={() => adjustCount(key as 'pushups' | 'situps' | 'squats', -5)}
                      >
                        <Text style={styles.incrementText}>-5</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.incrementButton}
                        onPress={() => adjustCount(key as 'pushups' | 'situps' | 'squats', 5)}
                      >
                        <Text style={styles.incrementText}>+5</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {key === 'run' && (
                    <Text style={styles.goalNote}>
                      {distanceKm.toFixed(2)} km from today&apos;s walk/run
                    </Text>
                  )}
                </View>
              </View>
            );
          })}

          <Text
            style={[
              styles.countdown,
              {
                color:
                  timeLeft < 3600
                    ? '#ff6b6b'
                    : timeLeft < 3 * 3600
                    ? '#f5a623'
                    : palette.textSecondary,
              },
            ]}
          >
            Time Remaining: {formatTime(timeLeft)}
          </Text>

          <Text style={styles.warningText}>
            ⚠️ Failure to complete daily quests will result in a penalty!
          </Text>

          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const palette = {
  background: '#0a1543',
  surface: '#132a73',
  border: '#19327f',
  primary: '#1b45d7',
  highlight: '#021fa0',
  textPrimary: '#ffffff',
  textSecondary: '#b0c4ff',
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 20,
  },
  modalContent: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: palette.border,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: palette.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 15,
    color: palette.textSecondary,
    marginBottom: 16,
    textAlign: 'center',
  },
  goalsHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: palette.textPrimary,
    textAlign: 'center',
  },
  goalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  goalLabel: { fontSize: 16, color: palette.textPrimary },
  goalInput: {
    width: 90,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    padding: 6,
    textAlign: 'center',
    backgroundColor: palette.background,
    color: palette.textPrimary,
  },
  incrementRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 6,
  },
  incrementButton: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#19327f',
  },
  incrementText: {
    fontSize: 12,
    color: palette.textPrimary,
    fontWeight: '600',
  },
  goalNote: {
    marginTop: 4,
    fontSize: 11,
    color: palette.textSecondary,
  },
  countdown: {
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 16,
  },
  warningText: {
    color: '#ff6b6b',
    textAlign: 'center',
    marginTop: 12,
    fontSize: 14,
  },
  closeButton: {
    marginTop: 20,
    backgroundColor: palette.primary,
    borderRadius: 8,
    paddingVertical: 10,
  },
  closeButtonText: {
    textAlign: 'center',
    color: palette.textPrimary,
    fontWeight: 'bold',
    fontSize: 16,
  },
});
