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
  const [lastResetDateKey, setLastResetDateKey] = useState<string | null>(null);
  const { user } = useAuth();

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
    if (!visible) return;

    let cancelled = false;

    (async () => {
      const granted = await requestHealthPermissions();
      if (!granted || cancelled) return;

      const summary = await getTodayHealthSummary();
      if (cancelled) return;

      const dist = Math.max(0, summary.distanceKm || 0);
      setDistanceKm(dist);

      setQuests((prev) => ({
        ...prev,
        run: `${dist.toFixed(2)}/${totalGoals.run}`,
      }));
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, setQuests]);

  useEffect(() => {
    setTimeLeft(secondsUntilMidnight());

    const interval = setInterval(() => {
      const remaining = secondsUntilMidnight();
      setTimeLeft(remaining);

      if (remaining <= 0) {
        // Daily reset logic – apply buff or penalty and reset quests.
        const todayKey = new Date().toISOString().slice(0, 10);
        if (lastResetDateKey !== todayKey) {
          const parseCount = (value: string, isRun = false) => {
            const raw = (value || '').split('/')[0] || '0';
            const n = isRun ? parseFloat(raw) : parseInt(raw, 10);
            return Number.isNaN(n) ? 0 : n;
          };

          const pushupsDone = parseCount(quests.pushups);
          const situpsDone = parseCount(quests.situps);
          const squatsDone = parseCount(quests.squats);
          const runDoneKm = parseCount(quests.run, true);

          const pushupsGoal = 50;
          const situpsGoal = 50;
          const squatsGoal = 50;
          const runGoal = 5;

          const completedAll =
            pushupsDone >= pushupsGoal &&
            situpsDone >= situpsGoal &&
            squatsDone >= squatsGoal &&
            runDoneKm >= runGoal;

          const questMultiplier = completedAll ? 1.1 : 0.8;

          if (user) {
            // Check previous multiplier and update (async)
            (async () => {
              try {
                const userRef = doc(db, 'users', user.uid);
                const userSnap = await getDoc(userRef);
                const prevMultiplier = userSnap.exists() ? (userSnap.data() as any)?.questBuffMultiplier : 1;
                
                await updateDoc(userRef, {
                  questBuffMultiplier: questMultiplier,
                  questLastResetAt: new Date().toISOString(),
                });
                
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
          setQuests({ pushups: '', situps: '', squats: '', run: '' });
          setTimeLeft(secondsUntilMidnight());
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const totalGoals: Record<string, number | string> = {
    pushups: 50,
    situps: 50,
    squats: 50,
    run: '5km',
  };

  const handleInput = (goal: string, text: string) => {
    const numeric = text.replace(/[^0-9]/g, '');
    const formatted =
      goal === 'run'
        ? `${numeric || 0}/${totalGoals[goal]}`
        : `${numeric || 0}/${totalGoals[goal]}`;
    setQuests((prev) => ({ ...prev, [goal]: formatted }));
  };

  // Helper to increment/decrement pushups, situps, squats with small buttons
  const adjustCount = (goal: 'pushups' | 'situps' | 'squats', delta: number) => {
    const currentRaw = (quests[goal] || '').split('/')[0] || '0';
    const current = parseInt(currentRaw.replace(/[^0-9]/g, ''), 10);
    const safeCurrent = Number.isNaN(current) ? 0 : current;
    const next = Math.max(0, safeCurrent + delta);
    const formatted = `${next}/${totalGoals[goal]}`;
    setQuests((prev) => ({ ...prev, [goal]: formatted }));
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
