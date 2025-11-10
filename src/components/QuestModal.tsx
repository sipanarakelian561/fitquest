import React from 'react';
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
  timeLeft: number;
  formatTime: (seconds: number) => string;
}

export default function QuestModal({
  visible,
  onClose,
  quests,
  setQuests,
  timeLeft,
  formatTime,
}: QuestModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>❗ Quest Info</Text>
          <Text style={styles.modalSubtitle}>
            Daily Quest: Train to Become Formidable
          </Text>

          <Text style={styles.goalsHeader}>Goals</Text>

          {['Pushups', 'Situps', 'Squats', 'Run'].map((goal, index) => (
            <View key={index} style={styles.goalRow}>
              <Text style={styles.goalLabel}>{goal}</Text>
              <TextInput
                style={styles.goalInput}
                keyboardType="numeric"
                placeholder="0 / 50"
                value={quests[goal.toLowerCase()]}
                onChangeText={(text) =>
                  setQuests((prev) => ({ ...prev, [goal.toLowerCase()]: text }))
                }
              />
            </View>
          ))}

          <Text
            style={[
              styles.countdown,
              {
                color:
                  timeLeft < 3600
                    ? '#e74c3c'
                    : timeLeft < 3 * 3600
                    ? '#f39c12'
                    : '#2ecc71',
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

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  modalSubtitle: { fontSize: 16, color: '#7f8c8d', marginBottom: 16 },
  goalsHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#34495e',
  },
  goalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  goalLabel: { fontSize: 16, color: '#2c3e50' },
  goalInput: {
    width: 80,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 6,
    textAlign: 'center',
  },
  countdown: {
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 16,
  },
  warningText: {
    color: '#e74c3c',
    textAlign: 'center',
    marginTop: 12,
    fontSize: 14,
  },
  closeButton: {
    marginTop: 20,
    backgroundColor: '#3498db',
    borderRadius: 8,
    paddingVertical: 10,
  },
  closeButtonText: { textAlign: 'center', color: '#fff', fontWeight: 'bold' },
});