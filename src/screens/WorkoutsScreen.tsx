import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  updateDoc,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

const { width } = Dimensions.get('window');

export default function WorkoutsScreen() {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [activeWorkout, setActiveWorkout] = useState(null);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeStartAt, setActiveStartAt] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef(null);

  const workoutPlans = [
    { id: '1', name: 'Morning Cardio Blast', duration: 30, calories: 250, difficulty: 'beginner', category: 'cardio', description: 'Start your day with energy-boosting cardio exercises' },
    { id: '2', name: 'Upper Body Strength', duration: 45, calories: 300, difficulty: 'intermediate', category: 'strength', description: 'Build muscle and strength in your upper body' },
    { id: '3', name: 'Yoga Flow', duration: 60, calories: 200, difficulty: 'beginner', category: 'yoga', description: 'Relaxing and strengthening yoga sequence' },
  ];

  const getDifficultyColor = (d) =>
    d === 'beginner' ? '#27ae60' : d === 'intermediate' ? '#f5a623' : '#ff6b6b';

  const filteredWorkouts = workoutPlans.filter(
    (w) =>
      (selectedCategory === 'all' || w.category === selectedCategory) &&
      (selectedDifficulty === 'all' || w.difficulty === selectedDifficulty)
  );

  const formatSeconds = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const startWorkout = (w) => {
    if (!user) {
      Alert.alert('Not signed in', 'Please sign in to start a workout.');
      return;
    }
    Alert.alert('Start Workout', `Start "${w.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Start',
        onPress: async () => {
          setActiveWorkout(w);
          setActiveSessionId('temp');
          setActiveStartAt(Date.now());
          setRemainingSeconds(w.duration * 60);
          setIsPaused(false);
        },
      },
    ]);
  };

  const stopWorkout = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setActiveWorkout(null);
    setRemainingSeconds(0);
    setIsPaused(false);
  };

  useEffect(() => {
    if (activeWorkout && activeStartAt && !isPaused) {
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - activeStartAt) / 1000);
        const total = activeWorkout.duration * 60;
        const rem = Math.max(0, total - elapsed);
        setRemainingSeconds(rem);
        if (rem === 0) stopWorkout();
      }, 1000);
      return () => clearInterval(timerRef.current);
    }
  }, [activeWorkout, activeStartAt, isPaused]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Workouts</Text>
        <Text style={styles.subtitle}>Choose your fitness adventure</Text>
      </View>

      {activeWorkout && (
        <View style={styles.activeWorkoutContainer}>
          <Text style={styles.activeWorkoutTitle}>Active Workout</Text>
          <View style={styles.activeWorkoutCard}>
            <Text style={styles.activeWorkoutName}>{activeWorkout.name}</Text>
            <Text style={styles.activeWorkoutTime}>{formatSeconds(remainingSeconds)} remaining</Text>
            <View style={styles.activeButtons}>
              <TouchableOpacity style={styles.pauseButton} onPress={() => setIsPaused(!isPaused)}>
                <Text style={styles.pauseText}>{isPaused ? 'Resume' : 'Pause'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.stopButton} onPress={stopWorkout}>
                <Text style={styles.stopText}>Stop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {['all', 'cardio', 'strength', 'yoga'].map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.filterButton, selectedCategory === c && styles.filterSelected]}
              onPress={() => setSelectedCategory(c)}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedCategory === c && styles.filterTextSelected,
                ]}
              >
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {['all', 'beginner', 'intermediate', 'advanced'].map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.filterButton, selectedDifficulty === d && styles.filterSelected]}
              onPress={() => setSelectedDifficulty(d)}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedDifficulty === d && styles.filterTextSelected,
                ]}
              >
                {d.charAt(0).toUpperCase() + d.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.workoutsContainer}>
        <Text style={styles.sectionTitle}>Workout Plans</Text>
        {filteredWorkouts.map((w) => (
          <TouchableOpacity key={w.id} style={styles.workoutCard} onPress={() => startWorkout(w)}>
            <View style={styles.workoutHeader}>
              <Text style={styles.workoutName}>{w.name}</Text>
              <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(w.difficulty) }]}>
                <Text style={styles.difficultyText}>{w.difficulty.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.workoutDescription}>{w.description}</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoText}>⏱ {w.duration} min</Text>
              <Text style={styles.infoText}>🔥 {w.calories} cal</Text>
            </View>
            <TouchableOpacity style={styles.startWorkoutButton} onPress={() => startWorkout(w)}>
              <Text style={styles.startWorkoutButtonText}>Start Workout</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </View>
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
  container: { flex: 1, backgroundColor: palette.background },
  header: { padding: 20, paddingTop: 40, backgroundColor: palette.primary },
  title: { fontSize: 28, fontWeight: 'bold', color: palette.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: 16, color: palette.textSecondary },
  activeWorkoutContainer: { padding: 20 },
  activeWorkoutTitle: { fontSize: 18, fontWeight: 'bold', color: palette.textPrimary, marginBottom: 8 },
  activeWorkoutCard: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: palette.border,
  },
  activeWorkoutName: { fontSize: 18, fontWeight: 'bold', color: palette.textPrimary },
  activeWorkoutTime: { fontSize: 16, color: palette.textSecondary, marginBottom: 10 },
  activeButtons: { flexDirection: 'row', gap: 12 },
  pauseButton: { backgroundColor: palette.primary, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 8 },
  stopButton: { backgroundColor: '#ff6b6b', borderRadius: 8, paddingHorizontal: 20, paddingVertical: 8 },
  pauseText: { color: palette.textPrimary, fontWeight: 'bold' },
  stopText: { color: '#fff', fontWeight: 'bold' },
  filtersContainer: { padding: 20, paddingTop: 10 },
  filterRow: { marginBottom: 10 },
  filterButton: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  filterSelected: { backgroundColor: palette.primary },
  filterText: { color: palette.textSecondary, fontSize: 14 },
  filterTextSelected: { color: palette.textPrimary, fontWeight: '600' },
  workoutsContainer: { padding: 20, paddingTop: 0 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', color: palette.textPrimary, marginBottom: 16 },
  workoutCard: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: palette.border,
  },
  workoutHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  workoutName: { fontSize: 18, fontWeight: 'bold', color: palette.textPrimary },
  difficultyBadge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  difficultyText: { color: '#fff', fontWeight: 'bold', fontSize: 10 },
  workoutDescription: { color: palette.textSecondary, marginBottom: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  infoText: { color: palette.textSecondary, fontSize: 12 },
  startWorkoutButton: { backgroundColor: palette.primary, borderRadius: 8, padding: 10, alignItems: 'center' },
  startWorkoutButtonText: { color: palette.textPrimary, fontSize: 16, fontWeight: 'bold' },
});
