import React, { useEffect, useMemo, useRef, useState } from 'react';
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

interface WorkoutsScreenProps {
  navigation: any;
}

interface Exercise {
  id: string;
  name: string;
  category: string;
  duration: number;
  calories: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  equipment: string[];
  description: string;
}

interface WorkoutPlan {
  id: string;
  name: string;
  description: string;
  duration: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  exercises: Exercise[];
  calories: number;
  category: string;
}

export default function WorkoutsScreen({ navigation }: WorkoutsScreenProps) {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [activeWorkout, setActiveWorkout] = useState<WorkoutPlan | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [totalWorkouts, setTotalWorkouts] = useState(0);
  const [totalMinutes, setTotalMinutes] = useState(0);
  const [totalCalories, setTotalCalories] = useState(0);
  const [streak, setStreak] = useState(0);
  const [equipped, setEquipped] = useState<string[]>([]);
  const [workoutsTodayCount, setWorkoutsTodayCount] = useState(0);
  const [activeStartAt, setActiveStartAt] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const formatSeconds = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const completeCurrentWorkout = async () => {
    if (!user || !activeWorkout || !activeSessionId) return;
    try {
      const plannedSeconds = (activeWorkout.duration ?? 0) * 60;
      const startedMs = activeStartAt ?? Date.now();
      const elapsedSeconds = Math.min(plannedSeconds, Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
      const actualMinutes = Math.max(0, Math.round(elapsedSeconds / 60));
      const calories = Math.round((activeWorkout.calories ?? 0) * (elapsedSeconds / Math.max(1, plannedSeconds)));
      await updateDoc(doc(db, 'users', user.uid, 'workoutSessions', activeSessionId), {
        completed: true,
        endedAt: serverTimestamp(),
        durationMinutes: actualMinutes,
        calories,
      });
      try {
        await addDoc(collection(db, 'users', user.uid, 'activity'), {
          type: 'workout_complete',
          title: 'Workout completed',
          description: activeWorkout.name,
          calories,
          createdAt: serverTimestamp(),
        });
      } catch {}
      // Update mission progress
      try {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const dateKey = `${yyyy}-${mm}-${dd}`;
        await updateMissionsOnWorkoutComplete(activeWorkout, dateKey);
      } catch {}
    } catch {}
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setActiveWorkout(null);
    setActiveSessionId(null);
    setActiveStartAt(null);
    setRemainingSeconds(0);
    setIsPaused(false);
    Alert.alert('Workout Completed!', 'Great job! Your workout has been saved.');
  };

  const updateMissionsOnWorkoutComplete = async (workout: WorkoutPlan, dateKey: string) => {
    if (!user) return;
    // Helper to increment mission and mark completed if meets target
    const incrementMission = async (missionId: string, options?: { uniqueByDate?: boolean }) => {
      const missionRef = doc(db, 'users', user.uid, 'missions', missionId);
      const snap = await getDoc(missionRef);
      if (!snap.exists()) return;
      const data: any = snap.data();
      if (options?.uniqueByDate && data.lastUpdatedDateKey === dateKey) return;
      const current = Number(data.progress ?? 0);
      const target = Number(data.target ?? 1);
      const next = current + 1;
      const update: any = {
        progress: next,
        completed: next >= target,
      };
      if (options?.uniqueByDate) update.lastUpdatedDateKey = dateKey;
      await updateDoc(missionRef, update);
    };

    // Daily: morning workout (simplified to any workout completion)
    await incrementMission('daily-morning-workout');
    // Weekly: cardio challenge only when workout is cardio
    if (workout.category === 'cardio') {
      await incrementMission('weekly-cardio');
    }
    // Monthly: streak of workout days (increment only once per day)
    await incrementMission('monthly-streak', { uniqueByDate: true });
  };

  const categories = ['all', 'cardio', 'strength', 'yoga', 'hiit', 'pilates'];
  const difficulties = ['all', 'beginner', 'intermediate', 'advanced'];

  const workoutPlans: WorkoutPlan[] = [
    {
      id: '1',
      name: 'Morning Cardio Blast',
      description: 'Start your day with energy-boosting cardio exercises',
      duration: 30,
      difficulty: 'beginner',
      calories: 250,
      category: 'cardio',
      exercises: [
        {
          id: '1',
          name: 'Jumping Jacks',
          category: 'cardio',
          duration: 5,
          calories: 50,
          difficulty: 'beginner',
          equipment: ['none'],
          description: 'Full body cardio exercise',
        },
        {
          id: '2',
          name: 'High Knees',
          category: 'cardio',
          duration: 5,
          calories: 40,
          difficulty: 'beginner',
          equipment: ['none'],
          description: 'Running in place with high knees',
        },
        {
          id: '3',
          name: 'Burpees',
          category: 'cardio',
          duration: 10,
          calories: 80,
          difficulty: 'intermediate',
          equipment: ['none'],
          description: 'Full body explosive movement',
        },
        {
          id: '4',
          name: 'Mountain Climbers',
          category: 'cardio',
          duration: 10,
          calories: 80,
          difficulty: 'intermediate',
          equipment: ['none'],
          description: 'Core and cardio combination',
        },
      ],
    },
    {
      id: '2',
      name: 'Upper Body Strength',
      description: 'Build muscle and strength in your upper body',
      duration: 45,
      difficulty: 'intermediate',
      calories: 300,
      category: 'strength',
      exercises: [
        {
          id: '5',
          name: 'Push-ups',
          category: 'strength',
          duration: 10,
          calories: 60,
          difficulty: 'beginner',
          equipment: ['none'],
          description: 'Classic upper body exercise',
        },
        {
          id: '6',
          name: 'Pull-ups',
          category: 'strength',
          duration: 10,
          calories: 80,
          difficulty: 'advanced',
          equipment: ['pull-up bar'],
          description: 'Upper body pulling exercise',
        },
        {
          id: '7',
          name: 'Dumbbell Rows',
          category: 'strength',
          duration: 15,
          calories: 100,
          difficulty: 'intermediate',
          equipment: ['dumbbells'],
          description: 'Back strengthening exercise',
        },
        {
          id: '8',
          name: 'Shoulder Press',
          category: 'strength',
          duration: 10,
          calories: 60,
          difficulty: 'intermediate',
          equipment: ['dumbbells'],
          description: 'Shoulder strengthening exercise',
        },
      ],
    },
    {
      id: '3',
      name: 'Yoga Flow',
      description: 'Relaxing and strengthening yoga sequence',
      duration: 60,
      difficulty: 'beginner',
      calories: 200,
      category: 'yoga',
      exercises: [
        {
          id: '9',
          name: 'Sun Salutation',
          category: 'yoga',
          duration: 15,
          calories: 50,
          difficulty: 'beginner',
          equipment: ['yoga mat'],
          description: 'Classic yoga warm-up sequence',
        },
        {
          id: '10',
          name: 'Warrior Poses',
          category: 'yoga',
          duration: 20,
          calories: 80,
          difficulty: 'beginner',
          equipment: ['yoga mat'],
          description: 'Strengthening standing poses',
        },
        {
          id: '11',
          name: 'Balance Poses',
          category: 'yoga',
          duration: 15,
          calories: 50,
          difficulty: 'intermediate',
          equipment: ['yoga mat'],
          description: 'Core and balance work',
        },
        {
          id: '12',
          name: 'Savasana',
          category: 'yoga',
          duration: 10,
          calories: 20,
          difficulty: 'beginner',
          equipment: ['yoga mat'],
          description: 'Final relaxation pose',
        },
      ],
    },
  ];

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'beginner': return '#27ae60';
      case 'intermediate': return '#f39c12';
      case 'advanced': return '#e74c3c';
      default: return '#95a5a6';
    }
  };

  const filteredWorkouts = workoutPlans.filter(workout => {
    const matchesCategory = selectedCategory === 'all' || workout.category === selectedCategory;
    const matchesDifficulty = selectedDifficulty === 'all' || workout.difficulty === selectedDifficulty;
    return matchesCategory && matchesDifficulty;
  });

  useEffect(() => {
    if (!user) {
      setTotalWorkouts(0);
      setTotalMinutes(0);
      setTotalCalories(0);
      setStreak(0);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'workoutSessions');
    const q = query(ref, where('completed', '==', true));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let count = 0;
      let minutes = 0;
      let calories = 0;
      const daysWithWorkouts = new Set<string>();
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        count += 1;
        minutes += Number(data.durationMinutes ?? 0);
        calories += Number(data.calories ?? 0);
        const d = (data.endedAt?.toDate?.() ?? data.startedAt?.toDate?.() ?? new Date());
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        daysWithWorkouts.add(key);
      });
      setTotalWorkouts(count);
      setTotalMinutes(minutes);
      setTotalCalories(calories);
      // Compute simple daily streak up to today
      let s = 0;
      const today = new Date();
      for (;;) {
        const d = new Date();
        d.setDate(today.getDate() - s);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (daysWithWorkouts.has(key)) {
          s += 1;
        } else {
          break;
        }
      }
      setStreak(s);
    });
    return unsubscribe;
  }, [user]);

  // Workout timer
  useEffect(() => {
    if (activeWorkout && activeStartAt != null && !isPaused) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - activeStartAt) / 1000);
        const total = (activeWorkout?.duration ?? 0) * 60;
        const rem = Math.max(0, total - elapsed);
        setRemainingSeconds(rem);
        if (rem === 0) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          completeCurrentWorkout();
        }
      }, 1000);
      return () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  }, [activeWorkout, activeStartAt, isPaused]);

  // Count workouts started today (increments on start, regardless of completion)
  useEffect(() => {
    if (!user) {
      setWorkoutsTodayCount(0);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'workoutSessions');
    const unsub = onSnapshot(ref, (snapshot) => {
      let count = 0;
      const today = new Date();
      const y = today.getFullYear();
      const m = today.getMonth();
      const d = today.getDate();
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        const started = data.startedAt?.toDate?.() ?? null;
        if (!started) return;
        if (started.getFullYear() === y && started.getMonth() === m && started.getDate() === d) {
          count += 1;
        }
      });
      setWorkoutsTodayCount(count);
    });
    return unsub;
  }, [user]);

  // Listen to equipped inventory
  useEffect(() => {
    if (!user) {
      setEquipped([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'inventory');
    const q = query(ref, where('equipped', '==', true));
    const unsub = onSnapshot(q, (snapshot) => {
      const names: string[] = [];
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        names.push(data.name);
      });
      setEquipped(names);
    });
    return unsub;
  }, [user]);

  const startWorkout = (workout: WorkoutPlan) => {
    if (!user) {
      Alert.alert('Not signed in', 'Please sign in to start a workout.');
      return;
    }
    Alert.alert(
      'Start Workout',
      `Ready to start "${workout.name}"?\n\nDuration: ${workout.duration} minutes\nCalories: ~${workout.calories}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start', onPress: async () => {
          try {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            const todayKey = `${yyyy}-${mm}-${dd}`;
            const docRef = await addDoc(collection(db, 'users', user.uid, 'workoutSessions'), {
              workoutId: workout.id,
              name: workout.name,
              category: workout.category,
              difficulty: workout.difficulty,
              plannedDuration: workout.duration,
              plannedCalories: workout.calories,
              startedAt: serverTimestamp(),
              dateKey: todayKey,
              completed: false,
            });
            setActiveWorkout(workout);
            setActiveSessionId(docRef.id);
            setActiveStartAt(Date.now());
            setRemainingSeconds(workout.duration * 60);
            setIsPaused(false);
          } catch (e: any) {
            Alert.alert('Error', e?.message ?? 'Failed to start workout');
          }
        }},
      ]
    );
  };

  const stopWorkout = () => {
    if (!user || !activeWorkout || !activeSessionId) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setActiveWorkout(null);
      setActiveSessionId(null);
      setActiveStartAt(null);
      setRemainingSeconds(0);
      return;
    }
    Alert.alert(
      'Stop Workout',
      'Are you sure you want to stop the current workout?',
      [
        { text: 'Continue', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: async () => {
          try {
            const plannedSeconds = (activeWorkout.duration ?? 0) * 60;
            const startedMs = activeStartAt ?? Date.now();
            const elapsedSeconds = Math.min(plannedSeconds, Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
            const actualMinutes = Math.max(0, Math.round(elapsedSeconds / 60));
            const calories = Math.round((activeWorkout.calories ?? 0) * (elapsedSeconds / Math.max(1, plannedSeconds)));
            await updateDoc(doc(db, 'users', user.uid, 'workoutSessions', activeSessionId), {
              completed: true,
              endedAt: serverTimestamp(),
              durationMinutes: actualMinutes,
              calories,
            });
            // Log recent activity
            try {
              await addDoc(collection(db, 'users', user.uid, 'activity'), {
                type: 'workout_complete',
                title: 'Workout completed',
                description: activeWorkout.name,
                calories,
                createdAt: serverTimestamp(),
              });
            } catch {}
          } catch (e: any) {
            // swallow; stats listener will reflect when available.
          }
          try {
            const now = new Date();
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            const dateKey = `${yyyy}-${mm}-${dd}`;
            await updateMissionsOnWorkoutComplete(activeWorkout, dateKey);
          } catch {}
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setActiveWorkout(null);
          setActiveSessionId(null);
          setActiveStartAt(null);
          setRemainingSeconds(0);
          setIsPaused(false);
          Alert.alert('Workout Completed!', 'Great job! Your workout has been saved.');
        }},
      ]
    );
  };

  const handlePauseResume = () => {
    if (!activeWorkout) return;
    if (!isPaused) {
      // Pause
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsPaused(true);
    } else {
      // Resume from remainingSeconds
      const total = (activeWorkout.duration ?? 0) * 60;
      const newStart = Date.now() - (total - remainingSeconds) * 1000;
      setActiveStartAt(newStart);
      setIsPaused(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Workouts</Text>
        <Text style={styles.subtitle}>Choose your fitness adventure</Text>
      </View>

      {/* Active Workout */}
      {activeWorkout && (
        <View style={styles.activeWorkoutContainer}>
          <Text style={styles.activeWorkoutTitle}>Active Workout</Text>
          <View style={styles.activeWorkoutCard}>
            <Text style={styles.activeWorkoutName}>{activeWorkout.name}</Text>
            <Text style={styles.activeWorkoutTime}>{formatSeconds(remainingSeconds)} remaining</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={styles.stopButton} onPress={handlePauseResume}>
                <Text style={styles.stopButtonText}>{isPaused ? 'Resume' : 'Pause'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.stopButton} onPress={stopWorkout}>
                <Text style={styles.stopButtonText}>Stop</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Equipped Gear */}
      {equipped.length > 0 && (
        <View style={styles.statsContainer}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{equipped.length}</Text>
            <Text style={styles.statLabel}>Equipped Items</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue} numberOfLines={1}>
              {equipped.slice(0, 2).join(', ')}{equipped.length > 2 ? '…' : ''}
            </Text>
            <Text style={styles.statLabel}>Gear</Text>
          </View>
        </View>
      )}

      {/* Quick Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{workoutsTodayCount}</Text>
          <Text style={styles.statLabel}>Workouts Today</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{(totalMinutes / 60).toFixed(1)}</Text>
          <Text style={styles.statLabel}>Hours</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{totalCalories}</Text>
          <Text style={styles.statLabel}>Calories</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{streak}</Text>
          <Text style={styles.statLabel}>Streak</Text>
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {categories.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.filterButton,
                selectedCategory === category && styles.filterButtonSelected,
              ]}
              onPress={() => setSelectedCategory(category)}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  selectedCategory === category && styles.filterButtonTextSelected,
                ]}
              >
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {difficulties.map((difficulty) => (
            <TouchableOpacity
              key={difficulty}
              style={[
                styles.filterButton,
                selectedDifficulty === difficulty && styles.filterButtonSelected,
              ]}
              onPress={() => setSelectedDifficulty(difficulty)}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  selectedDifficulty === difficulty && styles.filterButtonTextSelected,
                ]}
              >
                {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Workout Plans */}
      <View style={styles.workoutsContainer}>
        <Text style={styles.sectionTitle}>Workout Plans</Text>
        {filteredWorkouts.map((workout) => (
          <TouchableOpacity
            key={workout.id}
            style={styles.workoutCard}
            onPress={() => startWorkout(workout)}
          >
            <View style={styles.workoutHeader}>
              <Text style={styles.workoutName}>{workout.name}</Text>
              <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(workout.difficulty) }]}>
                <Text style={styles.difficultyText}>{workout.difficulty.toUpperCase()}</Text>
              </View>
            </View>

            <Text style={styles.workoutDescription}>{workout.description}</Text>

            <View style={styles.workoutInfo}>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>⏱️</Text>
                <Text style={styles.infoText}>{workout.duration} min</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>🔥</Text>
                <Text style={styles.infoText}>{workout.calories} cal</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>💪</Text>
                <Text style={styles.infoText}>{workout.exercises.length} exercises</Text>
              </View>
            </View>

            <View style={styles.exercisePreview}>
              <Text style={styles.exercisePreviewTitle}>Exercises:</Text>
              <Text style={styles.exercisePreviewText}>
                {workout.exercises.slice(0, 3).map(ex => ex.name).join(' • ')}
                {workout.exercises.length > 3 && ' • ...'}
              </Text>
            </View>

            <TouchableOpacity style={styles.startWorkoutButton} onPress={() => startWorkout(workout)}>
              <Text style={styles.startWorkoutButtonText}>Start Workout</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    padding: 20,
    paddingTop: 40,
    backgroundColor: '#9b59b6',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#e8d5f2',
  },
  activeWorkoutContainer: {
    padding: 20,
    paddingTop: 10,
  },
  activeWorkoutTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 8,
  },
  activeWorkoutCard: {
    backgroundColor: '#e74c3c',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  activeWorkoutName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  activeWorkoutTime: {
    fontSize: 16,
    color: '#fadbd8',
    marginBottom: 12,
  },
  stopButton: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  stopButtonText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: 'bold',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: '#ffffff',
    marginHorizontal: 20,
    marginTop: -10,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  filtersContainer: {
    padding: 20,
    paddingTop: 10,
  },
  filterRow: {
    marginBottom: 10,
  },
  filterButton: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e1e8ed',
  },
  filterButtonSelected: {
    backgroundColor: '#9b59b6',
    borderColor: '#9b59b6',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2c3e50',
  },
  filterButtonTextSelected: {
    color: '#ffffff',
  },
  workoutsContainer: {
    padding: 20,
    paddingTop: 0,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 16,
  },
  workoutCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  workoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  workoutName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    flex: 1,
  },
  difficultyBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  difficultyText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  workoutDescription: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 12,
  },
  workoutInfo: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIcon: {
    fontSize: 16,
    marginRight: 4,
  },
  infoText: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  exercisePreview: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 8,
    marginBottom: 12,
  },
  exercisePreviewTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 4,
  },
  exercisePreviewText: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  startWorkoutButton: {
    backgroundColor: '#9b59b6',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  startWorkoutButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
