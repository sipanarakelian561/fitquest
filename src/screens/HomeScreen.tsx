import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Dimensions, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import QuestModal from '../components/QuestModal';
import { useAuth } from '../contexts/AuthContext';

const { width, height } = Dimensions.get('window');

export default function HomeScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const [modalVisible, setModalVisible] = useState(false);
  const [quests, setQuests] = useState({
    pushups: '',
    situps: '',
    squats: '',
    run: '',
  });

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Character Placeholder */}
      <View style={styles.characterContainer}>
        <Image
          source={require("../assets/placeholder.jpg")}

          style={styles.characterImage}
          resizeMode="contain"
        />
      </View>

      {/* Start Button */}
      <TouchableOpacity
        style={styles.startButton}
        onPress={() => navigation.navigate('Workouts')}
      >
        <Text style={styles.startText}>Start</Text>
      </TouchableOpacity>

      {/* Quest Button (❗) */}
      <TouchableOpacity
        style={styles.questButton}
        onPress={() => setModalVisible(true)}
      >
        <Text style={styles.questButtonText}>❗</Text>
      </TouchableOpacity>

      {/* Quest Modal */}
      <QuestModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        quests={quests}
        setQuests={setQuests}
      />
    </ScrollView>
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
  container: {
    flexGrow: 1,
    backgroundColor: palette.background,
    justifyContent: 'center',
    alignItems: 'center',
    // Slight vertical padding so content sits comfortably between TopHUD and tab bar
    paddingVertical: 16,
  },
  characterContainer: {
    width: width * 0.9,
    // Slightly smaller so the character fits between HUD and bottom tabs on modern phones
    height: height * 0.45,
    justifyContent: 'center',
    alignItems: 'center',
  },
  characterImage: {
    width: '100%',
    height: '100%',
  },
  startButton: {
    backgroundColor: palette.highlight,
    borderRadius: 40,
    paddingVertical: 14,
    paddingHorizontal: 60,
    marginTop: 20,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 3,
  },
  startText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  questButton: {
    position: 'absolute',
    bottom: 25,
    right: 25,
    backgroundColor: palette.primary,
    borderRadius: 40,
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 5,
  },
  questButtonText: {
    fontSize: 30,
    color: '#fff',
  },
});
