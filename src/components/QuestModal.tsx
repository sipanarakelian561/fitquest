import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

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

  useEffect(() => {
    setTimeLeft(secondsUntilMidnight());

    const interval = setInterval(() => {
      const remaining = secondsUntilMidnight();
      setTimeLeft(remaining);

      if (remaining <= 0) {
        setQuests({ pushups: '', situps: '', squats: '', run: '' });
        setTimeLeft(secondsUntilMidnight());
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
                <TextInput
                  style={styles.goalInput}
                  keyboardType="numeric"
                  placeholder={`0 / ${totalGoals[key]}`}
                  placeholderTextColor={palette.textSecondary}
                  value={quests[key]}
                  onChangeText={(text) => handleInput(key, text)}
                />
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
