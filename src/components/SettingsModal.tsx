import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  volume: number;
  setVolume: React.Dispatch<React.SetStateAction<number>>;
}

export default function SettingsModal({
  visible,
  onClose,
  volume,
  setVolume,
}: SettingsModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Settings</Text>

          {/* Volume Control */}
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Volume</Text>
            <View style={styles.volumeControl}>
              <TouchableOpacity onPress={() => setVolume(Math.max(0, volume - 5))}>
                <Text style={styles.volumeButton}>-</Text>
              </TouchableOpacity>
              <Text style={styles.volumeValue}>{volume}</Text>
              <TouchableOpacity onPress={() => setVolume(Math.min(100, volume + 5))}>
                <Text style={styles.volumeButton}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Terms of Service */}
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel}>Terms of Service</Text>
            <TouchableOpacity>
              <Text style={styles.linkText}>View</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.button, styles.closeButton]}
            onPress={onClose}
          >
            <Text style={styles.buttonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: '#2c3e50',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  settingLabel: { fontSize: 16, fontWeight: '600', color: '#2c3e50' },
  volumeControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  volumeButton: { fontSize: 22, fontWeight: 'bold', color: '#3498db', paddingHorizontal: 10 },
  volumeValue: { fontSize: 16, fontWeight: '600', width: 35, textAlign: 'center' },
  linkText: { color: '#3498db', fontWeight: '600' },
  button: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 16 },
  closeButton: { backgroundColor: '#e74c3c', marginTop: 10 },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
});
