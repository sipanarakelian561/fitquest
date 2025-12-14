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

const palette = {
  background: '#0a1543',
  surface: '#132a73',
  border: '#19327f',
  primary: '#1b45d7',
  highlight: '#021fa0',
  textPrimary: '#ffffff',
  textSecondary: '#b0c4ff',
  danger: '#e74c3c',
};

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
              <TouchableOpacity
                style={styles.volumeButton}
                onPress={() => setVolume(Math.max(0, volume - 5))}
              >
                <Text style={styles.volumeButtonText}>−</Text>
              </TouchableOpacity>

              <Text style={styles.volumeValue}>{volume}</Text>

              <TouchableOpacity
                style={styles.volumeButton}
                onPress={() => setVolume(Math.min(100, volume + 5))}
              >
                <Text style={styles.volumeButtonText}>+</Text>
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

          {/* Close */}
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
    backgroundColor: 'rgba(5, 10, 40, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalContainer: {
    width: '85%',
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: palette.border,
  },

  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 20,
    textAlign: 'center',
    color: palette.textPrimary,
  },

  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },

  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.textSecondary,
  },

  volumeControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  volumeButton: {
    backgroundColor: palette.highlight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },

  volumeButtonText: {
    fontSize: 20,
    fontWeight: '700',
    color: palette.textPrimary,
  },

  volumeValue: {
    fontSize: 16,
    fontWeight: '600',
    width: 40,
    textAlign: 'center',
    color: palette.textPrimary,
  },

  linkText: {
    color: palette.primary,
    fontWeight: '600',
    fontSize: 15,
  },

  button: {
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 10,
  },

  closeButton: {
    backgroundColor: palette.primary,
  },

  buttonText: {
    color: palette.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
});
