import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  TextInput,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { collection, doc, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../config/firebase';
import QuestModal from '../components/QuestModal';

// @ts-nocheck

const { width } = Dimensions.get('window');

interface HomeScreenProps {
  navigation: any;
}

export default function HomeScreen({ navigation }: HomeScreenProps) {
  const { user } = useAuth();
  const [firstName, setFirstName] = useState<string | null>(null);
  const [todayCalories, setTodayCalories] = useState<number>(0);
  const [foodCaloriesToday, setFoodCaloriesToday] = useState<number>(0);
  const [workoutCaloriesToday, setWorkoutCaloriesToday] = useState<number>(0);
  const [activities, setActivities] = useState<any[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [timeLeft, setTimeLeft] = useState(24 * 60 * 60); // 24 hours in seconds

  // Countdown timer
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const quickActions = [
    { title: 'Start Workout', icon: '💪', screen: 'Workouts', color: '#e74c3c' },
    { title: 'Log Food', icon: '🍎', screen: 'Food', color: '#27ae60' },
    { title: 'View Missions', icon: '🎯', screen: 'Missions', color: '#f39c12' },
    { title: 'Battle Arena', icon: '⚔️', screen: 'Battle', color: '#9b59b6' },
  ];

  const stats = [
    { label: 'Net Calories', value: String(todayCalories), icon: '⚖️' },
    { label: 'Intake', value: String(foodCaloriesToday), icon: '🍽️' },
    { label: 'Burned', value: String(workoutCaloriesToday), icon: '💥' },
  ];

  useEffect(() => {
    if (!user) {
      setFirstName(null);
      setTodayCalories(0);
      setFoodCaloriesToday(0);
      setWorkoutCaloriesToday(0);
      return;
    }
    const userRef = doc(db, 'users', user.uid);
    const unsubUser = onSnapshot(userRef, (snap) => {
      const data: any = snap.data() || {};
      setFirstName(data.firstName ?? null);
    });

    return () => {
      unsubUser();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayKey = `${yyyy}-${mm}-${dd}`;

    const ref = collection(db, 'users', user.uid, 'foodEntries');
    const q = query(ref, where('dateKey', '==', todayKey));
    const unsub = onSnapshot(q, (snapshot) => {
      let total = 0;
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        const qty = Number(data.quantity ?? 0);
        const calPer100 = Number(data.foodCalories ?? 0);
        total += (calPer100 * qty) / 100;
      });
      setFoodCaloriesToday(Math.round(total));
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const ref = collection(db, 'users', user.uid, 'workoutSessions');
    const q = query(ref, where('completed', '==', true));
    const unsub = onSnapshot(q, (snapshot) => {
      let total = 0;
      const today = new Date();
      const y = today.getFullYear();
      const m = today.getMonth();
      const d = today.getDate();
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        const endedAt = data.endedAt?.toDate?.() ?? null;
        const startedAt = data.startedAt?.toDate?.() ?? null;
        const when = endedAt || startedAt;
        if (!when) return;
        if (when.getFullYear() === y && when.getMonth() === m && when.getDate() === d) {
          total += Number(data.calories ?? data.plannedCalories ?? 0);
        }
      });
      setWorkoutCaloriesToday(Math.round(total));
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    setTodayCalories(foodCaloriesToday - workoutCaloriesToday);
  }, [foodCaloriesToday, workoutCaloriesToday]);

  useEffect(() => {
    if (!user) {
      setActivities([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'activity');
    const q = query(ref, orderBy('createdAt', 'desc'), limit(10));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: any[] = [];
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        list.push({ id: docSnap.id, ...data });
      });
      setActivities(list);
    });
    return unsub;
  }, [user]);

  // Inputs for quests
  const [quests, setQuests] = useState({
    pushups: '',
    situps: '',
    squats: '',
    run: '',
  });

  return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.greeting}>Welcome back!</Text>
          <Text style={styles.userName}>{firstName || user?.displayName || 'Fitness Warrior'}</Text>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Today's Progress</Text>
          <View style={styles.statsGrid}>
            {stats.map((stat, index) => (
            // @ts-ignore - key is a special React prop not in ViewProps typings
              <View key={index} style={styles.statCard}>
                <Text style={styles.statIcon}>{stat.icon}</Text>
                <Text style={styles.statValue}>{stat.value}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsContainer}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            {quickActions.map((action, index) => (
              <TouchableOpacity
                key={index}
                style={[styles.actionCard, { backgroundColor: action.color }]}
                onPress={() => navigation.navigate(action.screen)}
              >
                <Text style={styles.actionIcon}>{action.icon}</Text>
                <Text style={styles.actionTitle}>{action.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Recent Activity */}
      <View style={styles.activityContainer}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        {activities.map((a) => {
          const icon = a.type === 'workout_complete' ? '🏃‍♂️' : a.type === 'food_add' ? '🥗' : a.type === 'food_remove' ? '🗑️' : a.type === 'mission_claim' ? '🎯' : '📌';
          const ts = a.createdAt?.toDate?.() ? a.createdAt.toDate() : null;
          const time = ts ? ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
          return (
            // @ts-ignore key prop
            <View key={a.id} style={styles.activityCard}>
              <Text style={styles.activityText}>{icon} {a.title}</Text>
              <Text style={styles.activityTime}>{time}</Text>
            </View>
          );
        })}
        {activities.length === 0 && (
          <View style={styles.activityCard}>
            <Text style={styles.activityText}>No recent activity yet</Text>
            <Text style={styles.activityTime}> </Text>
          </View>
        )}
      </View>

      {/* Quest Button */}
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
      timeLeft={timeLeft}
      formatTime={formatTime}
      />
</ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  header: { padding: 20, paddingTop: 40, backgroundColor: '#3498db' },
  greeting: { fontSize: 16, color: '#ecf0f1', marginBottom: 4 },
  userName: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  statsContainer: { padding: 20 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    width: (width - 60) / 2,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statIcon: { fontSize: 24, marginBottom: 8 },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#2c3e50' },
  statLabel: { fontSize: 12, color: '#7f8c8d', textAlign: 'center' },
  actionsContainer: { padding: 20, paddingTop: 0 },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  actionCard: {
    width: (width - 60) / 2,
    borderRadius: 12,
    padding: 20,
    marginBottom: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionIcon: { fontSize: 32, marginBottom: 8 },
  actionTitle: { fontSize: 14, fontWeight: '600', color: '#fff' },
  activityContainer: { padding: 20, paddingTop: 0 },
  activityCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityText: { fontSize: 16, color: '#2c3e50' },
  activityTime: { fontSize: 12, color: '#7f8c8d' },

  // Quest Modal Styles
  questButton: {
    position: 'absolute',
    bottom: 25,
    right: 25,
    backgroundColor: '#3498db',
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
  questButtonText: { fontSize: 30, color: '#fff' },
});
