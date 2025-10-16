import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';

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
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [activeWorkout, setActiveWorkout] = useState<WorkoutPlan | null>(null);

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

  const startWorkout = (workout: WorkoutPlan) => {
    Alert.alert(
      'Start Workout',
      `Ready to start "${workout.name}"?\n\nDuration: ${workout.duration} minutes\nCalories: ~${workout.calories}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start', onPress: () => {
          setActiveWorkout(workout);
          // Navigate to workout execution screen or start timer
          Alert.alert('Workout Started!', 'Good luck with your workout!');
        }},
      ]
    );
  };

  const stopWorkout = () => {
    Alert.alert(
      'Stop Workout',
      'Are you sure you want to stop the current workout?',
      [
        { text: 'Continue', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: () => {
          setActiveWorkout(null);
          Alert.alert('Workout Completed!', 'Great job! Your workout has been saved.');
        }},
      ]
    );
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
            <Text style={styles.activeWorkoutTime}>25:30 remaining</Text>
            <TouchableOpacity style={styles.stopButton} onPress={stopWorkout}>
              <Text style={styles.stopButtonText}>Stop Workout</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Quick Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>12</Text>
          <Text style={styles.statLabel}>Workouts</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>4.2</Text>
          <Text style={styles.statLabel}>Hours</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>1,250</Text>
          <Text style={styles.statLabel}>Calories</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>5</Text>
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

            <TouchableOpacity style={styles.startWorkoutButton}>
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
