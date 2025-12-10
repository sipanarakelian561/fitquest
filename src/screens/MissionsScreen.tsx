// @ts-nocheck
import React, { useEffect, useState } from 'react';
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
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

const { width } = Dimensions.get('window');

interface MissionsScreenProps {
  navigation: any;
}

interface Mission {
  id: string;
  title: string;
  description: string;
  type: 'daily' | 'weekly' | 'monthly' | 'special';
  progress: number;
  target: number;
  reward: string;
  completed: boolean;
  deadline?: string;
  claimed?: boolean;
}

//xp curve helper keeps it consistent with HUD
const xpNeededForLevel = (level: number): number => {
  return Math.max(100, level * 1000);
};

export default function MissionsScreen({ navigation }: MissionsScreenProps) {
  const { user } = useAuth();
  const [selectedType, setSelectedType] = useState('all');
  const [missions, setMissions] = useState<Mission[]>([]);

  const types = ['all', 'daily', 'weekly', 'monthly', 'special'];

  const missionTemplates: Mission[] = [
    {
      id: 'daily-steps',
      title: 'Daily Steps Goal',
      description: 'Walk 10,000 steps today',
      type: 'daily',
      progress: 0,
      target: 10000,
      reward: '50 XP + Energy Boost',
      completed: false,
    },
    {
      id: 'daily-morning-workout',
      title: 'Morning Workout',
      description: 'Complete a 30-minute morning workout',
      type: 'daily',
      progress: 0,
      target: 1,
      reward: '100 XP + Protein Shake',
      completed: false,
    },
    {
      id: 'weekly-cardio',
      title: 'Weekly Cardio Challenge',
      description: 'Complete 5 cardio sessions this week',
      type: 'weekly',
      progress: 0,
      target: 5,
      reward: '500 XP + Cardio Badge',
      completed: false,
      deadline: '3 days left',
    },
    {
      id: 'daily-hydration',
      title: 'Hydration Master',
      description: 'Drink 8 glasses of water today',
      type: 'daily',
      progress: 0,
      target: 8,
      reward: '75 XP + Hydration Boost',
      completed: false,
    },
    {
      id: 'monthly-streak',
      title: 'Monthly Fitness Streak',
      description: 'Work out for 20 days this month',
      type: 'monthly',
      progress: 0,
      target: 20,
      reward: '2000 XP + Streak Master Badge',
      completed: false,
      deadline: '18 days left',
    },
    {
      id: 'special-new-year',
      title: 'New Year Resolution',
      description: 'Complete 100 workouts this year',
      type: 'special',
      progress: 0,
      target: 100,
      reward: '10000 XP + Resolution Badge',
      completed: false,
    },
  ];

  const getWeekKey = (d: Date) => {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(
      (((date as any) - (yearStart as any)) / 86400000 + 1) / 7
    );
    return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  };

  const getPeriodKey = (type: string, now = new Date()) => {
    if (type === 'daily') {
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
    if (type === 'weekly') return getWeekKey(now);
    if (type === 'monthly') {
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      return `${yyyy}-${mm}`;
    }
    return 'all-time';
  };

  useEffect(() => {
    if (!user) {
      setMissions([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'missions');
    const unsubscribe = onSnapshot(ref, async (snapshot) => {
      if (snapshot.empty) {
        await Promise.all(
          missionTemplates.map((m) =>
            setDoc(
              doc(db, 'users', user.uid, 'missions', m.id),
              {
                ...m,
                periodKey: getPeriodKey(m.type),
                claimed: false,
              },
              { merge: true }
            )
          )
        );
        return;
      }

      const list: Mission[] = [];
      const updates: Promise<any>[] = [];
      snapshot.forEach((d) => {
        const data: any = d.data();
        const currentKey = getPeriodKey(data.type);
        if (data.type && data.periodKey && data.periodKey !== currentKey) {
          updates.push(
            updateDoc(doc(db, 'users', user.uid, 'missions', d.id), {
              progress: 0,
              completed: false,
              claimed: false,
              periodKey: currentKey,
            })
          );
        }
        list.push({
          id: d.id,
          title: data.title,
          description: data.description,
          type: data.type,
          progress: Number(data.progress ?? 0),
          target: Number(data.target ?? 1),
          reward: data.reward,
          completed: Boolean(data.completed),
          deadline: data.deadline ?? undefined,
          claimed: Boolean(data.claimed),
        });
      });

      if (updates.length > 0) await Promise.all(updates);
      setMissions(list);
    });
    return unsubscribe;
  }, [user]);

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'daily':
        return '#1b45d7';
      case 'weekly':
        return '#021fa0';
      case 'monthly':
        return '#132a73';
      case 'special':
        return '#19327f';
      default:
        return '#b0c4ff';
    }
  };

  const getProgressPercentage = (p: number, t: number) =>
    Math.min((p / t) * 100, 100);

  const claimReward = async (mission: Mission) => {
    if (!user) return;

    if (mission.claimed) {
      Alert.alert('Already claimed', 'You have already claimed this reward.');
      return;
    }

    Alert.alert(
      'Claim Reward',
      `You completed "${mission.title}"!\nReward: ${mission.reward}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Claim',
          onPress: async () => {
            try {
              //Mark mission as claimed
              await updateDoc(
                doc(db, 'users', user.uid, 'missions', mission.id),
                { claimed: true }
              );

              //Parses XP from rewards string
              const xpMatch = /([0-9]+)\s*XP/i.exec(mission.reward);
              const gained = xpMatch ? parseInt(xpMatch[1], 10) : 0;

              if (gained > 0) {
                const userRef = doc(db, 'users', user.uid);

                //update XP, level, xpToNext, dailyQuestsCompleted
                await runTransaction(db, async (tx) => {
                  const snap = await tx.get(userRef);
                  const data: any = snap.exists() ? snap.data() : {};

                  let level = Number(data.level ?? 1);
                  let xp = Number(data.xp ?? 0) + gained;
                  let xpToNext = Number(
                    data.xpToNext ?? xpNeededForLevel(level)
                  );

                  let dailyQuestsCompleted = Number(
                    data.dailyQuestsCompleted ?? 0
                  );

                  // Count daily missions towards daily quest progress
                  if (mission.type === 'daily') {
                    dailyQuestsCompleted += 1;
                  }

                  // Handles level ups
                  while (xp >= xpToNext) {
                    xp -= xpToNext;
                    level += 1;
                    xpToNext = xpNeededForLevel(level);
                  }

                  tx.update(userRef, {
                    xp,
                    level,
                    xpToNext,
                    dailyQuestsCompleted,
                  });
                });
              }

              Alert.alert(
                'Reward Claimed',
                gained > 0
                  ? 'XP added to your account.'
                  : 'Reward claimed successfully.'
              );
            } catch (e: any) {
              Alert.alert('Error', e?.message ?? 'Failed to claim reward');
            }
          },
        },
      ]
    );
  };

  const filtered = missions.filter(
    (m) => selectedType === 'all' || m.type === selectedType
  );

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Missions</Text>
        <Text style={styles.subtitle}>
          Complete challenges to earn rewards
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
      >
        {types.map((type) => (
          <TouchableOpacity
            key={type}
            style={[
              styles.filterButton,
              selectedType === type && styles.filterButtonSelected,
            ]}
            onPress={() => setSelectedType(type)}
          >
            <Text
              style={[
                styles.filterText,
                selectedType === type && styles.filterTextSelected,
              ]}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.missionsContainer}>
        {filtered.map((mission) => (
          <View key={mission.id} style={styles.card}>
            <View style={styles.headerRow}>
              <Text style={styles.cardTitle}>{mission.title}</Text>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: getTypeColor(mission.type) },
                ]}
              >
                <Text style={styles.badgeText}>
                  {mission.type.toUpperCase()}
                </Text>
              </View>
            </View>

            <Text style={styles.description}>{mission.description}</Text>

            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${getProgressPercentage(
                      mission.progress,
                      mission.target
                    )}%`,
                    backgroundColor: mission.completed
                      ? '#1b45d7'
                      : getTypeColor(mission.type),
                  },
                ]}
              />
            </View>
            <Text style={styles.progressText}>
              {mission.progress}/{mission.target}
            </Text>

            <Text style={styles.reward}>🎁 {mission.reward}</Text>

            {mission.deadline && (
              <Text style={styles.deadlineText}>{mission.deadline}</Text>
            )}

            {mission.completed && !mission.claimed ? (
              <TouchableOpacity
                style={styles.claimButton}
                onPress={() => claimReward(mission)}
              >
                <Text style={styles.claimText}>Claim Reward</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.continueButton}
                onPress={() => navigation.navigate('Workouts')}
              >
                <Text style={styles.continueText}>Continue Mission</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1543' },
  header: { padding: 20, paddingTop: 40, backgroundColor: '#132a73' },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  subtitle: { fontSize: 16, color: '#b0c4ff' },
  filterRow: { padding: 20, paddingTop: 10 },
  filterButton: {
    backgroundColor: '#132a73',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  filterButtonSelected: {
    backgroundColor: '#1b45d7',
    borderColor: '#1b45d7',
  },
  filterText: { fontSize: 14, color: '#b0c4ff', fontWeight: '500' },
  filterTextSelected: { color: '#ffffff' },
  missionsContainer: { padding: 20, paddingTop: 0 },
  card: {
    backgroundColor: '#132a73',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-be
