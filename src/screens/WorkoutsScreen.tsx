// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
  TextInput,
} from 'react-native';
import { 
  doc, 
  getDoc, 
  collection, 
  getDocs, 
  setDoc,
  addDoc,
  updateDoc,
  runTransaction,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp,
  increment as firestoreIncrement
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Vibration } from 'react-native';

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
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const [exerciseLogs, setExerciseLogs] = useState({});
  const [nextExerciseName, setNextExerciseName] = useState<string | null>(null);
  const [fitnessGoal, setFitnessGoal] = useState<string | null>(null);
  const [userWeightKg, setUserWeightKg] = useState<number | null>(null);
  const [workoutPlans, setWorkoutPlans] = useState<any[]>([]);
  const timerRef = useRef(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const [activeWorkoutContainerY, setActiveWorkoutContainerY] = useState<number | null>(null);

  // Load user's fitness goal and weight to personalize workout ordering and targets
  useEffect(() => {
    if (!user) {
      setFitnessGoal(null);
      setUserWeightKg(null);
      return;
    }
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
          const data: any = snap.data();
          setFitnessGoal(data.fitnessGoal || null);
          const w = typeof data.weight === 'number' ? data.weight : Number(data.weight);
          setUserWeightKg(!isNaN(w) && w > 0 ? w : null);
        }
      } catch {
        // ignore profile load errors, fall back to defaults
      }
    })();
  }, [user]);

  // Scroll to active workout container when workout starts
  useEffect(() => {
    if (activeWorkout && activeWorkoutContainerY !== null && scrollViewRef.current) {
      // Small delay to ensure the container is fully rendered
      const timeoutId = setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: activeWorkoutContainerY - 20, animated: true });
      }, 150);
      return () => clearTimeout(timeoutId);
    }
  }, [activeWorkout, activeWorkoutContainerY]);

  // Update mission progress based on workout completion
  const updateMissionProgressFromWorkout = async (uid: string, workout: any) => {
    if (!workout) return;
    
    try {
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      
      // Get week key for weekly missions
      const getWeekKey = (d: Date) => {
        const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        const dayNum = date.getUTCDay() || 7;
        date.setUTCDate(date.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((date as any) - (yearStart as any)) / 86400000 + 1) / 7);
        return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
      };
      
      const weekKey = getWeekKey(today);
      const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
      
      // Check if workout is cardio (for weekly-cardio mission)
      const isCardio = workout.category === 'cardio' || 
                       workout.bestFor?.some((goal: string) => goal.toLowerCase().includes('cardio')) ||
                       workout.name?.toLowerCase().includes('cardio');
      
      // Update daily-morning-workout mission
      const dailyWorkoutRef = doc(db, 'users', uid, 'missions', 'daily-morning-workout');
      const dailyWorkoutSnap = await getDoc(dailyWorkoutRef);
      if (dailyWorkoutSnap.exists()) {
        const dailyData: any = dailyWorkoutSnap.data();
        const periodKey = dailyData.periodKey || todayKey;
        if (periodKey === todayKey) {
          const currentProgress = Number(dailyData.progress ?? 0);
          const target = Number(dailyData.target ?? 1);
          await updateDoc(dailyWorkoutRef, {
            progress: Math.min(target, currentProgress + 1),
            completed: Math.min(target, currentProgress + 1) >= target,
          });
        }
      }
      
      // Update weekly-cardio mission (if workout is cardio)
      if (isCardio) {
        const weeklyCardioRef = doc(db, 'users', uid, 'missions', 'weekly-cardio');
        const weeklyCardioSnap = await getDoc(weeklyCardioRef);
        if (weeklyCardioSnap.exists()) {
          const weeklyData: any = weeklyCardioSnap.data();
          const periodKey = weeklyData.periodKey || weekKey;
          if (periodKey === weekKey) {
            const currentProgress = Number(weeklyData.progress ?? 0);
            const target = Number(weeklyData.target ?? 5);
            await updateDoc(weeklyCardioRef, {
              progress: Math.min(target, currentProgress + 1),
              completed: Math.min(target, currentProgress + 1) >= target,
            });
          }
        }
      }
      
      // Update daily-agility-drill mission (if workout contains jumping jacks or agility exercises)
      const workoutNameLower = (workout.name || '').toLowerCase();
      const workoutDescLower = (workout.description || '').toLowerCase();
      const hasAgilityExercise = workoutNameLower.includes('jumping jack') || 
                                 workoutNameLower.includes('agility') ||
                                 workoutDescLower.includes('jumping jack') ||
                                 workoutDescLower.includes('agility') ||
                                 (workout.exercises && workout.exercises.some((ex: any) => 
                                   (ex.name || '').toLowerCase().includes('jumping jack') ||
                                   (ex.name || '').toLowerCase().includes('agility')
                                 ));
      
      if (hasAgilityExercise) {
        const agilityDrillRef = doc(db, 'users', uid, 'missions', 'daily-agility-drill');
        const agilityDrillSnap = await getDoc(agilityDrillRef);
        if (agilityDrillSnap.exists()) {
          const agilityData: any = agilityDrillSnap.data();
          const periodKey = agilityData.periodKey || todayKey;
          if (periodKey === todayKey) {
            // Estimate jumping jacks: assume 1 workout = ~20-30 jumping jacks
            // Or count actual jumping jacks from exercises if available
            let jumpingJacksCount = 0;
            if (workout.exercises) {
              workout.exercises.forEach((ex: any) => {
                const exName = (ex.name || '').toLowerCase();
                if (exName.includes('jumping jack')) {
                  // Try to extract reps if available
                  const reps = Number(ex.reps || ex.targetReps || 20);
                  jumpingJacksCount += reps;
                }
              });
            }
            // Default to 25 if no specific count found
            if (jumpingJacksCount === 0) {
              jumpingJacksCount = 25;
            }
            
            const currentProgress = Number(agilityData.progress ?? 0);
            const target = Number(agilityData.target ?? 50);
            await updateDoc(agilityDrillRef, {
              progress: Math.min(target, currentProgress + jumpingJacksCount),
              completed: Math.min(target, currentProgress + jumpingJacksCount) >= target,
            });
          }
        }
      }
      
      // Save workout record for tracking first (needed for monthly streak calculation)
      const workoutsRef = collection(db, 'users', uid, 'workouts');
      await addDoc(workoutsRef, {
        workoutId: workout.id,
        workoutName: workout.name,
        completedAt: serverTimestamp(),
        duration: workout.duration,
        category: workout.category,
      });
      
      // Update monthly-streak mission (count unique workout days)
      const monthlyStreakRef = doc(db, 'users', uid, 'missions', 'monthly-streak');
      const monthlyStreakSnap = await getDoc(monthlyStreakRef);
      if (monthlyStreakSnap.exists()) {
        const monthlyData: any = monthlyStreakSnap.data();
        const periodKey = monthlyData.periodKey || monthKey;
        if (periodKey === monthKey) {
          // Get unique workout days this month (now includes the workout we just saved)
          const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
          const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
          const workoutsQuery = query(
            workoutsRef,
            where('completedAt', '>=', monthStart),
            where('completedAt', '<', monthEnd)
          );
          const workoutsSnap = await getDocs(workoutsQuery);
          const uniqueDays = new Set();
          workoutsSnap.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.completedAt) {
              const workoutDate = data.completedAt.toDate ? data.completedAt.toDate() : new Date(data.completedAt);
              const dayKey = `${workoutDate.getFullYear()}-${String(workoutDate.getMonth() + 1).padStart(2, '0')}-${String(workoutDate.getDate()).padStart(2, '0')}`;
              uniqueDays.add(dayKey);
            }
          });
          
          const currentProgress = uniqueDays.size;
          const target = Number(monthlyData.target ?? 20);
          await updateDoc(monthlyStreakRef, {
            progress: Math.min(target, currentProgress),
            completed: currentProgress >= target,
          });
        }
      }
      
      // Update special-new-year mission (total workouts completed)
      const specialNewYearRef = doc(db, 'users', uid, 'missions', 'special-new-year');
      const specialNewYearSnap = await getDoc(specialNewYearRef);
      if (specialNewYearSnap.exists()) {
        const specialData: any = specialNewYearSnap.data();
        const userSnap = await getDoc(doc(db, 'users', uid));
        const userData: any = userSnap.data();
        const totalWorkouts = Number(userData.workoutsCompleted ?? 0);
        const target = Number(specialData.target ?? 100);
        
        await updateDoc(specialNewYearRef, {
          progress: Math.min(target, totalWorkouts),
          completed: totalWorkouts >= target,
        });
      }
    } catch (error) {
      console.warn('Failed to update mission progress from workout:', error);
    }
  };

  // Initialize and load workout plans from Firebase
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    
    const initializeWorkoutPlans = async () => {
      try {
        const plansRef = collection(db, 'workoutPlans');
        const snapshot = await getDocs(plansRef);
        
        if (snapshot.empty) {
          // Initialize workout plans in Firebase if they don't exist
          console.log('[Workouts] Initializing workout plans in Firebase...');
          const batch = [];
          for (const plan of defaultWorkoutPlans) {
            const planRef = doc(db, 'workoutPlans', plan.id);
            batch.push(setDoc(planRef, plan));
          }
          await Promise.all(batch);
          console.log('[Workouts] Workout plans initialized in Firebase');
          setWorkoutPlans(defaultWorkoutPlans);
        } else {
          // Set up real-time listener for workout plans
          unsubscribe = onSnapshot(
            query(plansRef, orderBy('id')),
            (snapshot) => {
              const plans: any[] = [];
              snapshot.forEach((docSnap) => {
                plans.push({ id: docSnap.id, ...docSnap.data() });
              });
              setWorkoutPlans(plans);
              console.log('[Workouts] Loaded', plans.length, 'workout plans from Firebase');
            },
            (error) => {
              console.warn('[Workouts] Error listening to workout plans:', error);
              setWorkoutPlans(defaultWorkoutPlans);
            }
          );
        }
      } catch (error) {
        console.warn('[Workouts] Failed to load workout plans from Firebase, using defaults:', error);
        setWorkoutPlans(defaultWorkoutPlans);
      }
    };

    initializeWorkoutPlans();
    
    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  // Base workout plans with simple exercise structures.
  // Some exercises include target reps and a weightFactor that scales suggested
  // weight based on the user's bodyweight.
  // Each major fitness goal has 5 plans, matching the structure you outlined.
  const defaultWorkoutPlans = [
    // 1. Weight Loss – 5 Plans
    {
      id: 'wl-1',
      name: 'WL-1: Full-Body HIIT Circuit',
      code: 'WL-1',
      duration: 38,
      calories: 350,
      difficulty: 'beginner',
      category: 'cardio',
      bestFor: ['Weight Loss', 'General Fitness', 'Endurance Training'],
      description: '3x/week full-body HIIT circuit with warm-up, 3 rounds, finisher, and cool-down.',
      exercises: [
        { id: 'warmup', name: 'Warm-up – 5 min (light jog, mobility)', type: 'timed' },
        {
          id: 'circuit',
          name: 'Main Circuit – 3 rounds (40s work / 20s rest)',
          type: 'timed',
          notes:
            'Squat to press, push-ups, bent-over rows, alternating reverse lunges, mountain climbers, Russian twists.',
        },
        {
          id: 'finisher',
          name: 'Finisher – 4 min high knees (Tabata 20s on / 10s off)',
          type: 'timed',
        },
        { id: 'cooldown', name: 'Cool-down – 5 min walk + stretching', type: 'timed' },
      ],
    },
    {
      id: 'wl-2',
      name: 'WL-2: Cardio + Strength Split',
      code: 'WL-2',
      duration: 45,
      calories: 400,
      difficulty: 'intermediate',
      category: 'mixed',
      bestFor: ['Weight Loss', 'General Fitness'],
      description:
        '4x/week mix of full-body strength and cardio intervals / longer steady-state cardio.',
      exercises: [
        {
          id: 'strength-day',
          name: 'Full-Body Strength (Mon/Thu)',
          type: 'strength',
          targetReps: 10,
          sets: 3,
          notes:
            'Goblet squats, dumbbell bench press, one-arm rows, RDLs, planks. Log any main lift you want to track.',
        },
        {
          id: 'cardio-intervals',
          name: 'Cardio Intervals (Tue) – 10×(1 min fast / 1 min easy)',
          type: 'timed',
        },
        {
          id: 'long-cardio',
          name: 'Longer Cardio (Sat) – 35–45 min steady moderate pace',
          type: 'timed',
        },
      ],
    },
    {
      id: 'wl-3',
      name: 'WL-3: EMOM Burner',
      code: 'WL-3',
      duration: 32,
      calories: 350,
      difficulty: 'intermediate',
      category: 'cardio',
      bestFor: ['Weight Loss', 'General Fitness', 'Strength Training'],
      description:
        '3x/week 30–35 min EMOM-style session for efficient fat loss and conditioning.',
      exercises: [
        { id: 'warmup', name: 'Warm-up – 5 min', type: 'timed' },
        {
          id: 'emom1',
          name: 'EMOM Block 1 – 10 min (odd: swings, even: push-ups)',
          type: 'strength',
          targetReps: 10,
          sets: 10,
          weightFactor: 0.3,
        },
        {
          id: 'emom2',
          name: 'EMOM Block 2 – 10 min (odd: lunges, even: sit-ups)',
          type: 'strength',
          targetReps: 12,
          sets: 10,
        },
        { id: 'finisher', name: 'Finisher – 5 min brisk cardio', type: 'timed' },
        { id: 'cooldown', name: 'Cool-down – 5 min', type: 'timed' },
      ],
    },
    {
      id: 'wl-4',
      name: 'WL-4: Hybrid Heavy + HIIT',
      code: 'WL-4',
      duration: 48,
      calories: 450,
      difficulty: 'advanced',
      category: 'mixed',
      bestFor: ['Weight Loss', 'Strength Training', 'Muscle Gain'],
      description:
        '4x/week heavy upper/lower strength days paired with short HIIT and moderate/longer cardio days.',
      exercises: [
        {
          id: 'heavy-lower',
          name: 'Heavy Lower + HIIT (Mon)',
          type: 'strength',
          targetReps: 6,
          sets: 4,
          weightFactor: 0.7,
          notes: 'Squats, RDLs, walking lunges, then 8×20s sprint / 40s walk.',
        },
        {
          id: 'cardio-mod',
          name: 'Moderate Cardio (Tue)',
          type: 'timed',
          notes: 'Similar to WL-2 intervals / steady-state.',
        },
        {
          id: 'heavy-upper',
          name: 'Heavy Upper + HIIT (Thu)',
          type: 'strength',
          targetReps: 6,
          sets: 4,
          weightFactor: 0.6,
          notes: 'Bench/press, rows/pulldowns, overhead press + short HIIT on bike.',
        },
        {
          id: 'cardio-long',
          name: 'Longer Cardio (Sat)',
          type: 'timed',
        },
      ],
    },
    {
      id: 'wl-5',
      name: 'WL-5: Low-Impact High Volume',
      code: 'WL-5',
      duration: 55,
      calories: 450,
      difficulty: 'intermediate',
      category: 'cardio',
      bestFor: ['Weight Loss', 'General Fitness', 'Endurance Training'],
      description:
        'Joint-friendly 5x/week plan with long low-impact cardio and light full-body circuits.',
      exercises: [
        {
          id: 'low-impact-cardio',
          name: 'Low-Impact Cardio Day – 30–40 min steady',
          type: 'timed',
        },
        {
          id: 'light-circuit',
          name: 'Light Circuit Day – 3 rounds of 45s/15s stations',
          type: 'strength',
          targetReps: 12,
          sets: 3,
          notes: 'Step-ups, wall push-ups, band rows, glute bridges, seated press, bird-dogs.',
        },
      ],
    },

    // 2. Muscle Gain (Hypertrophy) – 5 Plans
    {
      id: 'mg-1',
      name: 'MG-1: Full-Body Beginner',
      code: 'MG-1',
      duration: 55,
      calories: 300,
      difficulty: 'beginner',
      category: 'strength',
      bestFor: ['Muscle Gain', 'General Fitness', 'Strength Training'],
      description:
        '3x/week full-body A/B routine focused on foundational compound lifts and core stability.',
      exercises: [
        {
          id: 'mg1-squat',
          name: 'Squat (3×8–10)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
          weightFactor: 0.5,
        },
        {
          id: 'mg1-bench',
          name: 'Bench press / Push-ups (3×8–10)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
          weightFactor: 0.4,
        },
        {
          id: 'mg1-row',
          name: 'Bent-over row (3×8–10)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
          weightFactor: 0.4,
        },
        { id: 'mg1-core', name: 'Core: Plank / Side plank (3×30–45s)', type: 'timed' },
      ],
    },
    {
      id: 'mg-2',
      name: 'MG-2: Upper/Lower Split',
      code: 'MG-2',
      duration: 60,
      calories: 350,
      difficulty: 'intermediate',
      category: 'strength',
      bestFor: ['Muscle Gain', 'Strength Training'],
      description:
        '4x/week upper/lower split with moderate-to-heavy compounds and accessory work.',
      exercises: [
        {
          id: 'mg2-upper1',
          name: 'Upper 1 (Bench, Row, Incline DB, Pulldown, Laterals, Triceps)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.6,
        },
        {
          id: 'mg2-lower1',
          name: 'Lower 1 (Squat, RDL, Leg press, Calves, Hanging leg raise)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.7,
        },
        {
          id: 'mg2-upper2',
          name: 'Upper 2 (variants of presses/rows/pulldowns)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
        },
        {
          id: 'mg2-lower2',
          name: 'Lower 2 (front squats/hip thrusts variants)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
        },
      ],
    },
    {
      id: 'mg-3',
      name: 'MG-3: Push/Pull/Legs (PPL)',
      code: 'MG-3',
      duration: 65,
      calories: 400,
      difficulty: 'advanced',
      category: 'strength',
      bestFor: ['Muscle Gain', 'Strength Training'],
      description:
        '5–6x/week high-volume PPL rotation with compounds and isolation work for all major groups.',
      exercises: [
        {
          id: 'mg3-push',
          name: 'Push Day (bench, overhead press, incline DB, laterals, triceps)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.6,
        },
        {
          id: 'mg3-pull',
          name: 'Pull Day (deadlift, pulldown, row, face pulls, curls)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.7,
        },
        {
          id: 'mg3-legs',
          name: 'Leg Day (squat, leg press, lunges, curls, calves)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.7,
        },
      ],
    },
    {
      id: 'mg-4',
      name: 'MG-4: Strength–Hypertrophy Hybrid',
      code: 'MG-4',
      duration: 60,
      calories: 330,
      difficulty: 'advanced',
      category: 'strength',
      bestFor: ['Muscle Gain', 'Strength Training'],
      description:
        '4x/week heavy upper/lower + volume upper/lower hybrid for strength and size.',
      exercises: [
        {
          id: 'mg4-heavy-upper',
          name: 'Heavy Upper (Bench, Pull-ups/Lat pulldown, Rows, OHP)',
          type: 'strength',
          targetReps: 5,
          sets: 5,
          weightFactor: 0.75,
        },
        {
          id: 'mg4-heavy-lower',
          name: 'Heavy Lower (Squats, Deadlifts + accessories)',
          type: 'strength',
          targetReps: 5,
          sets: 5,
          weightFactor: 0.8,
        },
        {
          id: 'mg4-volume-upper',
          name: 'Volume Upper (Incline DB, cable rows, laterals, arms)',
          type: 'strength',
          targetReps: 10,
          sets: 4,
        },
        {
          id: 'mg4-volume-lower',
          name: 'Volume Lower (leg press, RDL, lunges, calves)',
          type: 'strength',
          targetReps: 10,
          sets: 4,
        },
      ],
    },
    {
      id: 'mg-5',
      name: 'MG-5: Specialized Weak-Point Plan',
      code: 'MG-5',
      duration: 60,
      calories: 320,
      difficulty: 'advanced',
      category: 'strength',
      bestFor: ['Muscle Gain', 'Strength Training'],
      description:
        '4x/week plan focusing extra volume on a weak area (e.g., glutes, chest, back).',
      exercises: [
        {
          id: 'mg5-focus1',
          name: 'Focus Day 1 (e.g., Glutes + Quads)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.7,
        },
        {
          id: 'mg5-upper',
          name: 'Upper Day (balanced pressing/rowing/arms)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
        },
        {
          id: 'mg5-focus2',
          name: 'Focus Day 2 (e.g., Glutes + Hamstrings)',
          type: 'strength',
          targetReps: 8,
          sets: 4,
          weightFactor: 0.7,
        },
        {
          id: 'mg5-upper2',
          name: 'Upper Day 2 (lighter volume)',
          type: 'strength',
          targetReps: 10,
          sets: 3,
        },
      ],
    },

    // 3. General Fitness – 5 Plans
    {
      id: 'gf-1',
      name: 'GF-1: 3-Day Full-Body + 2 Light Cardio',
      code: 'GF-1',
      duration: 50,
      calories: 300,
      difficulty: 'beginner',
      category: 'mixed',
      bestFor: ['General Fitness', 'Weight Loss'],
      description:
        'Baseline 3 strength + 2 light cardio days per week for balanced general fitness.',
      exercises: [
        {
          id: 'gf1-strength',
          name: 'Full-body strength (Mon/Wed/Fri)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
        {
          id: 'gf1-cardio',
          name: 'Light Cardio + Stretch (Tue/Thu – 30 min + 10 min stretch)',
          type: 'timed',
        },
      ],
    },
    {
      id: 'gf-2',
      name: 'GF-2: 4-Day Strength + 1 Interval Cardio',
      code: 'GF-2',
      duration: 60,
      calories: 350,
      difficulty: 'intermediate',
      category: 'mixed',
      bestFor: ['General Fitness', 'Muscle Gain', 'Weight Loss'],
      description:
        'Upper/lower strength split plus one day of interval cardio for heart and muscle health.',
      exercises: [
        {
          id: 'gf2-upper',
          name: 'Upper Strength (Mon/Thu)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
        {
          id: 'gf2-lower',
          name: 'Lower Strength (Tue/Fri)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
        {
          id: 'gf2-interval',
          name: 'Interval Cardio (Wed or Sat – 20–25 min)',
          type: 'timed',
        },
      ],
    },
    {
      id: 'gf-3',
      name: 'GF-3: Cross-Training Mix',
      code: 'GF-3',
      duration: 60,
      calories: 350,
      difficulty: 'intermediate',
      category: 'mixed',
      bestFor: ['General Fitness', 'Endurance Training'],
      description:
        '3–4x/week blend of strength circuit, different cardio modes, sport, and optional yoga/walk.',
      exercises: [
        { id: 'gf3-strength', name: 'Strength circuit day', type: 'strength', targetReps: 10, sets: 3 },
        { id: 'gf3-cardio', name: 'Swim/bike day', type: 'timed' },
        { id: 'gf3-sport', name: 'Sport day (basketball, soccer, etc.)', type: 'timed' },
        { id: 'gf3-yoga', name: 'Optional yoga / long walk day', type: 'timed' },
      ],
    },
    {
      id: 'gf-4',
      name: 'GF-4: Time-Crunched 30-Min Sessions',
      code: 'GF-4',
      duration: 30,
      calories: 250,
      difficulty: 'beginner',
      category: 'mixed',
      bestFor: ['General Fitness', 'Weight Loss'],
      description:
        '4x/week 30-minute circuits with a mix of strength-biased and cardio-biased days.',
      exercises: [
        {
          id: 'gf4-strength',
          name: 'Strength-Biased Circuit (2 days)',
          type: 'strength',
          targetReps: 12,
          sets: 3,
        },
        {
          id: 'gf4-cardio',
          name: 'Cardio-Biased Circuit (2 days)',
          type: 'timed',
        },
      ],
    },
    {
      id: 'gf-5',
      name: 'GF-5: Mobility + Strength Combo',
      code: 'GF-5',
      duration: 45,
      calories: 250,
      difficulty: 'beginner',
      category: 'mixed',
      bestFor: ['General Fitness', 'Strength Training', 'Endurance Training'],
      description:
        '3x/week sessions with mobility, full-body strength, and light cardio cool-down.',
      exercises: [
        { id: 'gf5-mobility', name: 'Mobility 10–15 min', type: 'timed' },
        {
          id: 'gf5-strength',
          name: 'Full-body strength (squats, rows, presses, hinges)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
        { id: 'gf5-cardio', name: 'Light cardio cool-down 5–10 min', type: 'timed' },
      ],
    },

    // 4. Endurance Training – 5 Plans
    {
      id: 'en-1',
      name: 'EN-1: Start-to-Run Base',
      code: 'EN-1',
      duration: 35,
      calories: 300,
      difficulty: 'beginner',
      category: 'cardio',
      bestFor: ['Endurance Training', 'Weight Loss', 'General Fitness'],
      description:
        '3x/week beginner-friendly run/walk intervals to build a base without overdoing it.',
      exercises: [
        { id: 'en1-warmup', name: '5 min brisk walk', type: 'timed' },
        {
          id: 'en1-intervals',
          name: '20–25 min: 1 min easy jog / 2 min walk',
          type: 'timed',
        },
        { id: 'en1-cooldown', name: '5–10 min cool-down + stretch', type: 'timed' },
      ],
    },
    {
      id: 'en-2',
      name: 'EN-2: Steady-State Foundation',
      code: 'EN-2',
      duration: 45,
      calories: 400,
      difficulty: 'intermediate',
      category: 'cardio',
      bestFor: ['Endurance Training', 'General Fitness'],
      description:
        '3–4x/week mainly conversational-pace runs/rides with one slightly longer session.',
      exercises: [
        { id: 'en2-easy', name: '2–3× 30–40 min easy sessions', type: 'timed' },
        { id: 'en2-long', name: '1× 45–60 min longer session', type: 'timed' },
      ],
    },
    {
      id: 'en-3',
      name: 'EN-3: Tempo and Intervals',
      code: 'EN-3',
      duration: 50,
      calories: 450,
      difficulty: 'advanced',
      category: 'cardio',
      bestFor: ['Endurance Training'],
      description:
        '4x/week mix of easy, tempo, and interval sessions to push aerobic and anaerobic fitness.',
      exercises: [
        { id: 'en3-easy', name: '2× 30–40 min easy', type: 'timed' },
        {
          id: 'en3-tempo',
          name: 'Tempo: 10 min easy, 15–20 min hard, 10 min easy',
          type: 'timed',
        },
        {
          id: 'en3-interval',
          name: 'Intervals: 4–6×3 min hard / 2–3 min easy',
          type: 'timed',
        },
      ],
    },
    {
      id: 'en-4',
      name: 'EN-4: Event Prep (5K–10K)',
      code: 'EN-4',
      duration: 60,
      calories: 500,
      difficulty: 'advanced',
      category: 'cardio',
      bestFor: ['Endurance Training'],
      description:
        '4–5x/week structure designed to prep for a race event over 6–8 weeks.',
      exercises: [
        { id: 'en4-easy', name: 'Easy 30–40 min (Mon)', type: 'timed' },
        {
          id: 'en4-intervals',
          name: 'Intervals (Tue): e.g., 8×400 m @ race pace with equal rest',
          type: 'timed',
        },
        {
          id: 'en4-tempo',
          name: 'Tempo / race-pace run (Thu)',
          type: 'timed',
        },
        { id: 'en4-long', name: 'Long run 60–75 min (Sat)', type: 'timed' },
      ],
    },
    {
      id: 'en-5',
      name: 'EN-5: Mixed-Mode Endurance',
      code: 'EN-5',
      duration: 50,
      calories: 400,
      difficulty: 'intermediate',
      category: 'cardio',
      bestFor: ['Endurance Training', 'General Fitness'],
      description:
        '3–4x/week rotating through run, bike, row/swim, and optional hike/long walk.',
      exercises: [
        { id: 'en5-run', name: 'Run session 30–40 min', type: 'timed' },
        { id: 'en5-bike', name: 'Bike session 30–40 min', type: 'timed' },
        { id: 'en5-row', name: 'Row/Swim 30–40 min', type: 'timed' },
        { id: 'en5-hike', name: 'Optional hike / long walk', type: 'timed' },
      ],
    },

    // 5. Strength Training – 5 Plans
    {
      id: 'st-1',
      name: 'ST-1: Novice Linear Strength',
      code: 'ST-1',
      duration: 55,
      calories: 250,
      difficulty: 'beginner',
      category: 'strength',
      bestFor: ['Strength Training', 'Muscle Gain'],
      description:
        '3x/week simple A/B linear progression with squats, presses, rows, and deadlifts.',
      exercises: [
        {
          id: 'st1-squat',
          name: 'Squat – 3×5',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.8,
        },
        {
          id: 'st1-bench',
          name: 'Bench press – 3×5',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.7,
        },
        {
          id: 'st1-row',
          name: 'Barbell row – 3×5',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.6,
        },
        {
          id: 'st1-deadlift',
          name: 'Deadlift – 1×5 (heavy)',
          type: 'strength',
          targetReps: 5,
          sets: 1,
          weightFactor: 1.0,
        },
      ],
    },
    {
      id: 'st-2',
      name: 'ST-2: 4-Day Upper/Lower Strength',
      code: 'ST-2',
      duration: 60,
      calories: 280,
      difficulty: 'intermediate',
      category: 'strength',
      bestFor: ['Strength Training', 'Muscle Gain'],
      description:
        '4x/week heavy and light upper/lower sessions focusing on big lifts and volume support.',
      exercises: [
        {
          id: 'st2-heavy-upper',
          name: 'Heavy Upper (3–5 sets of 3–5 reps)',
          type: 'strength',
          targetReps: 5,
          sets: 5,
          weightFactor: 0.8,
        },
        {
          id: 'st2-heavy-lower',
          name: 'Heavy Lower (squat/deadlift focus)',
          type: 'strength',
          targetReps: 5,
          sets: 5,
          weightFactor: 0.9,
        },
        {
          id: 'st2-light-upper',
          name: 'Light/Volume Upper (6–8 reps)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
        {
          id: 'st2-light-lower',
          name: 'Light/Volume Lower (6–8 reps)',
          type: 'strength',
          targetReps: 8,
          sets: 3,
        },
      ],
    },
    {
      id: 'st-3',
      name: 'ST-3: 5/3/1-Style Template',
      code: 'ST-3',
      duration: 65,
      calories: 300,
      difficulty: 'advanced',
      category: 'strength',
      bestFor: ['Strength Training'],
      description:
        '4x/week, each day centered around one main lift in 5/3/1 waves, plus assistance.',
      exercises: [
        {
          id: 'st3-squat',
          name: 'Squat Day (5/3/1 sets)',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.85,
        },
        {
          id: 'st3-bench',
          name: 'Bench Day (5/3/1 sets)',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.8,
        },
        {
          id: 'st3-deadlift',
          name: 'Deadlift Day (5/3/1 sets)',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.9,
        },
        {
          id: 'st3-press',
          name: 'Overhead Press Day (5/3/1 sets)',
          type: 'strength',
          targetReps: 5,
          sets: 3,
          weightFactor: 0.7,
        },
      ],
    },
    {
      id: 'st-4',
      name: 'ST-4: Strength + Power',
      code: 'ST-4',
      duration: 60,
      calories: 300,
      difficulty: 'advanced',
      category: 'strength',
      bestFor: ['Strength Training', 'Endurance Training'],
      description:
        '3–4x/week combining explosive lifts (jumps, cleans) with heavy strength work.',
      exercises: [
        {
          id: 'st4-power-squat',
          name: 'Power + Squat Day (box jumps + squats)',
          type: 'strength',
          targetReps: 3,
          sets: 5,
          weightFactor: 0.85,
        },
        {
          id: 'st4-power-bench',
          name: 'Bench + Med Ball Throws',
          type: 'strength',
          targetReps: 5,
          sets: 4,
          weightFactor: 0.8,
        },
        {
          id: 'st4-power-dead',
          name: 'Deadlift + Box Jumps/Core',
          type: 'strength',
          targetReps: 3,
          sets: 4,
          weightFactor: 0.9,
        },
      ],
    },
    {
      id: 'st-5',
      name: 'ST-5: Strength Maintenance',
      code: 'ST-5',
      duration: 45,
      calories: 230,
      difficulty: 'intermediate',
      category: 'strength',
      bestFor: ['Strength Training', 'Endurance Training', 'General Fitness'],
      description:
        '2–3x/week short sessions to maintain strength during busy or endurance-focused phases.',
      exercises: [
        {
          id: 'st5-day1',
          name: 'Day 1: Squat, Bench, Row (3×3–5)',
          type: 'strength',
          targetReps: 3,
          sets: 3,
          weightFactor: 0.8,
        },
        {
          id: 'st5-day2',
          name: 'Day 2: Deadlift, Overhead Press, Pull-ups (2–3×3–5)',
          type: 'strength',
          targetReps: 3,
          sets: 3,
          weightFactor: 0.85,
        },
      ],
    },
  ];

  const getDifficultyColor = (d) =>
    d === 'beginner' ? '#27ae60' : d === 'intermediate' ? '#f5a623' : '#ff6b6b';

  const getDifficultyLabel = (d: string) => {
    const upper = (d || '').toUpperCase();
    if (upper === 'INTERMEDIATE') return 'INT';
    if (upper === 'BEGINNER') return 'BEGIN';
    if (upper === 'ADVANCED') return 'ADV';
    return upper;
  };

  const filteredWorkouts = workoutPlans.filter(
    (w) =>
      (selectedCategory === 'all' || w.category === selectedCategory) &&
      (selectedDifficulty === 'all' || w.difficulty === selectedDifficulty)
  );

  // Sort so plans that best match the user's fitness goal appear first
  const sortedWorkouts = [...filteredWorkouts].sort((a, b) => {
    if (!fitnessGoal) return 0;
    const aMatch = Array.isArray(a.bestFor) && a.bestFor.includes(fitnessGoal);
    const bMatch = Array.isArray(b.bestFor) && b.bestFor.includes(fitnessGoal);
    if (aMatch === bMatch) return 0;
    return aMatch ? -1 : 1;
  });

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
          setCurrentExerciseIndex(0);
          setExerciseLogs({});
          setNextExerciseName(null);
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
    setCurrentExerciseIndex(0);
    setNextExerciseName(null);
  };

  const handleNextExercise = async () => {
    if (!activeWorkout || !activeWorkout.exercises || activeWorkout.exercises.length === 0) {
      return;
    }
    const nextIndex = currentExerciseIndex + 1;
    if (nextIndex < activeWorkout.exercises.length) {
      const next = activeWorkout.exercises[nextIndex];
      setCurrentExerciseIndex(nextIndex);
      setNextExerciseName(next?.name || null);
      try {
        Vibration.vibrate(300);
      } catch {
        // ignore vibration errors (e.g. simulators)
      }
      if (next?.name) {
        setTimeout(() => {
          setNextExerciseName(null);
        }, 2000);
      }
    } else {
      // Before counting the workout as completed, ensure all requirements are met
      const unmet = (activeWorkout.exercises || []).filter((ex) => {
        if (ex.type !== 'strength' || !ex.targetReps) return false;
        const log = exerciseLogs[ex.id];
        const repsDone = Number(log?.reps || 0);
        return repsDone < ex.targetReps;
      });

      if (unmet.length > 0) {
        const names = unmet.map((ex) => ex.name).join(', ');
        Alert.alert(
          'Requirements not met',
          `You still have required reps left on: ${names}.\nUpdate your reps before finishing this workout.`
        );
        return;
      }

      // Track workout completion in Firebase and update missions
      if (user) {
        // Use IIFE to handle async operations
        (async () => {
          try {
            const userRef = doc(db, 'users', user.uid);
            
            // Use atomic increment to avoid version conflicts
            // Retry up to 3 times if there's a version conflict
            let retries = 3;
            while (retries > 0) {
              try {
                await updateDoc(userRef, {
                  workoutsCompleted: firestoreIncrement(1),
                  lastWorkoutCompletedAt: serverTimestamp(),
                });
                break; // Success, exit retry loop
              } catch (error: any) {
                retries--;
                if (retries === 0 || error?.code !== 'failed-precondition') {
                  throw error; // Re-throw if not a version conflict or out of retries
                }
                // Wait a bit before retrying
                await new Promise(resolve => setTimeout(resolve, 100));
              }
            }
            
            // Update mission progress based on workout completion
            await updateMissionProgressFromWorkout(user.uid, activeWorkout);
          } catch (error) {
            console.warn('Failed to track workout completion:', error);
            // Still show completion alert even if tracking fails
          }
        })();
      }
      
      Alert.alert('Workout complete', 'You finished all required exercises in this plan.');
      stopWorkout();
    }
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
    <ScrollView ref={scrollViewRef} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Workouts</Text>
        <Text style={styles.subtitle}>
          {fitnessGoal
            ? `Plans prioritized for: ${fitnessGoal}`
            : 'Choose your fitness adventure'}
        </Text>
      </View>

      {activeWorkout && (
        // Active workout panel with current exercise + logging
        (() => {
          const exercises = activeWorkout.exercises || [];
          const currentExercise =
            exercises.length > 0 ? exercises[currentExerciseIndex] : null;
          const upcomingExercise =
            exercises.length > currentExerciseIndex + 1
              ? exercises[currentExerciseIndex + 1]
              : null;
          const log =
            currentExercise && exerciseLogs[currentExercise.id]
              ? exerciseLogs[currentExercise.id]
              : { reps: '', weight: '' };
          const suggestedWeight =
            currentExercise &&
            currentExercise.weightFactor &&
            userWeightKg &&
            userWeightKg > 0
              ? Math.round(userWeightKg * currentExercise.weightFactor)
              : null;
          const goalMet =
            currentExercise &&
            currentExercise.targetReps &&
            log &&
            Number(log.reps || 0) >= currentExercise.targetReps;

          return (
            <View 
              style={styles.activeWorkoutContainer}
              onLayout={(event) => {
                const { y } = event.nativeEvent.layout;
                setActiveWorkoutContainerY(y);
              }}
            >
              <Text style={styles.activeWorkoutTitle}>Active Workout</Text>
              {nextExerciseName && (
                <View style={styles.nextExerciseBanner}>
                  <Text style={styles.nextExerciseBannerText}>
                    Next up: {nextExerciseName}
                  </Text>
                </View>
              )}
              <View style={styles.activeWorkoutCard}>
                <Text style={styles.activeWorkoutName}>{activeWorkout.name}</Text>
                <Text style={styles.activeWorkoutTime}>
                  {formatSeconds(remainingSeconds)} remaining
                </Text>

                {currentExercise && (
                  <View style={styles.currentExerciseBlock}>
                    <Text style={styles.currentExerciseLabel}>Current exercise</Text>
                    <Text style={styles.currentExerciseName}>
                      {currentExercise.name}
                    </Text>
                    {suggestedWeight !== null && (
                      <Text style={styles.suggestedWeightText}>
                        Suggested weight: {suggestedWeight} kg
                      </Text>
                    )}
                    {currentExercise.targetReps && (
                      <Text style={styles.targetText}>
                        Target: {currentExercise.targetReps} reps ×{' '}
                        {currentExercise.sets || 3} sets
                      </Text>
                    )}

                    {currentExercise.type === 'strength' && (
                      <View style={styles.logRow}>
                        <View style={styles.logField}>
                          <Text style={styles.logLabel}>Reps</Text>
                          <TextInput
                            style={styles.logBoxInput}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor={palette.textSecondary}
                            value={log.reps}
                            onChangeText={(text) =>
                              setExerciseLogs((prev) => ({
                                ...prev,
                                [currentExercise.id]: {
                                  ...(prev[currentExercise.id] || { reps: '', weight: '' }),
                                  reps: text.replace(/[^0-9]/g, ''),
                                },
                              }))
                            }
                          />
                        </View>
                        <View style={styles.logField}>
                          <Text style={styles.logLabel}>Weight (kg)</Text>
                          <TextInput
                            style={styles.logBoxInput}
                            keyboardType="numeric"
                            placeholder={suggestedWeight ? String(suggestedWeight) : '0'}
                            placeholderTextColor={palette.textSecondary}
                            value={log.weight}
                            onChangeText={(text) =>
                              setExerciseLogs((prev) => ({
                                ...prev,
                                [currentExercise.id]: {
                                  ...(prev[currentExercise.id] || { reps: '', weight: '' }),
                                  weight: text.replace(/[^0-9.]/g, ''),
                                },
                              }))
                            }
                          />
                        </View>
                      </View>
                    )}

                    {currentExercise.type === 'strength' && goalMet !== null && (
                      <Text
                        style={[
                          styles.goalStatusText,
                          goalMet ? styles.goalMet : styles.goalNotMet,
                        ]}
                      >
                        {goalMet ? 'Goal met for this exercise ✅' : 'Goal not met yet'}
                      </Text>
                    )}

                    {upcomingExercise && (
                      <Text style={styles.upNextText}>
                        Up next: {upcomingExercise.name}
                      </Text>
                    )}
                  </View>
                )}

                <View style={styles.activeButtons}>
                  <TouchableOpacity
                    style={styles.pauseButton}
                    onPress={() => setIsPaused(!isPaused)}
                  >
                    <Text style={styles.pauseText}>
                      {isPaused ? 'Resume' : 'Pause'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.stopButton}
                    onPress={stopWorkout}
                  >
                    <Text style={styles.stopText}>Stop</Text>
                  </TouchableOpacity>
                </View>

                {activeWorkout.exercises && activeWorkout.exercises.length > 0 && (
                  <TouchableOpacity
                    style={styles.nextExerciseButton}
                    onPress={handleNextExercise}
                  >
                    <Text style={styles.nextExerciseButtonText}>
                      {currentExerciseIndex + 1 >= activeWorkout.exercises.length
                        ? 'Finish Workout'
                        : 'Next Exercise'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })()
      )}

      {/* Filters */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterContainerFirst}>
        {['all', 'cardio', 'strength', 'mixed'].map((c) => (
          <TouchableOpacity
            key={c}
            style={[
              styles.filterButton,
              selectedCategory === c && styles.filterSelected,
            ]}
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterContainer}>
        {['all', 'beginner', 'intermediate', 'advanced'].map((d) => (
          <TouchableOpacity
            key={d}
            style={[
              styles.filterButton,
              selectedDifficulty === d && styles.filterSelected,
            ]}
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

      <View style={styles.workoutsContainer}>
        <Text style={styles.sectionTitle}>Workout Plans</Text>
        {sortedWorkouts.map((w) => (
          <TouchableOpacity key={w.id} style={styles.workoutCard} onPress={() => startWorkout(w)}>
            <View style={styles.workoutHeader}>
              <Text style={styles.workoutName}>{w.name}</Text>
              <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(w.difficulty) }]}>
                <Text style={styles.difficultyText} numberOfLines={1} ellipsizeMode="clip">
                  {getDifficultyLabel(w.difficulty)}
                </Text>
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
  nextExerciseBanner: {
    backgroundColor: '#1b45d7',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  nextExerciseBannerText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  currentExerciseBlock: {
    width: '100%',
    marginTop: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#0f225d',
  },
  currentExerciseLabel: {
    fontSize: 12,
    color: palette.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  currentExerciseName: {
    fontSize: 16,
    color: palette.textPrimary,
    fontWeight: '700',
    marginBottom: 4,
  },
  suggestedWeightText: {
    fontSize: 13,
    color: palette.textSecondary,
    marginBottom: 2,
  },
  targetText: {
    fontSize: 13,
    color: palette.textSecondary,
    marginBottom: 8,
  },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 4,
  },
  logField: {
    flex: 1,
    marginRight: 8,
  },
  logLabel: {
    fontSize: 12,
    color: palette.textSecondary,
    marginBottom: 4,
  },
  logBoxInput: {
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    color: palette.textPrimary,
    fontSize: 14,
  },
  goalStatusText: {
    fontSize: 13,
    marginTop: 6,
  },
  goalMet: {
    color: '#4ade80',
  },
  goalNotMet: {
    color: '#f5a623',
  },
  upNextText: {
    marginTop: 8,
    fontSize: 13,
    color: palette.textSecondary,
  },
  activeButtons: { flexDirection: 'row', gap: 12 },
  pauseButton: { backgroundColor: palette.primary, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 8 },
  stopButton: { backgroundColor: '#ff6b6b', borderRadius: 8, paddingHorizontal: 20, paddingVertical: 8 },
  pauseText: { color: palette.textPrimary, fontWeight: 'bold' },
  stopText: { color: '#fff', fontWeight: 'bold' },
  nextExerciseButton: {
    marginTop: 12,
    backgroundColor: palette.highlight,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  nextExerciseButtonText: {
    color: palette.textPrimary,
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'center',
  },
  filterContainerFirst: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 },
  filterContainer: { paddingHorizontal: 20, paddingBottom: 20 },
  filterButton: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  filterSelected: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  filterText: { fontSize: 14, fontWeight: '500', color: palette.textSecondary },
  filterTextSelected: { color: palette.textPrimary },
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
  workoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  workoutName: {
    flexShrink: 1,
    marginRight: 8,
    fontSize: 18,
    fontWeight: 'bold',
    color: palette.textPrimary,
  },
  difficultyBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 10,
  },
  workoutDescription: { color: palette.textSecondary, marginBottom: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  infoText: { color: palette.textSecondary, fontSize: 12 },
  startWorkoutButton: { backgroundColor: palette.primary, borderRadius: 8, padding: 10, alignItems: 'center' },
  startWorkoutButtonText: { color: palette.textPrimary, fontSize: 16, fontWeight: 'bold' },
});
