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
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

// @ts-nocheck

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
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
    const weekNo = Math.ceil((((date as any) - (yearStart as any)) / 86400000 + 1)/7);
    return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2,'0')}`;
  };

  const getPeriodKey = (type: string, now = new Date()) => {
    if (type === 'daily') {
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
    if (type === 'weekly') {
      return getWeekKey(now);
    }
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
        // Seed from templates
        await Promise.all(
          missionTemplates.map((m) =>
            setDoc(doc(db, 'users', user.uid, 'missions', m.id), {
              title: m.title,
              description: m.description,
              type: m.type,
              progress: 0,
              target: m.target,
              reward: m.reward,
              completed: false,
              deadline: m.deadline ?? null,
              claimed: false,
              periodKey: getPeriodKey(m.type),
            }, { merge: true })
          )
        );
        return; // next snapshot will populate
      }
      const list: Mission[] = [];
      const updates: Promise<any>[] = [];
      snapshot.forEach((d) => {
        const data: any = d.data();
        // Reset progress if period changed
        const currentKey = getPeriodKey(data.type);
        if (data.type && data.periodKey && data.periodKey !== currentKey) {
          updates.push(updateDoc(doc(db, 'users', user.uid, 'missions', d.id), {
            progress: 0,
            completed: false,
            claimed: false,
            periodKey: currentKey,
          }));
        } else if (data.type && !data.periodKey) {
          updates.push(updateDoc(doc(db, 'users', user.uid, 'missions', d.id), {
            periodKey: currentKey,
          }));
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
      if (updates.length > 0) {
        try { await Promise.all(updates); } catch {}
      }
      // Ensure new templates exist
      const existing = new Set(list.map(m => m.id));
      const toCreate = missionTemplates.filter(t => !existing.has(t.id));
      if (toCreate.length > 0) {
        await Promise.all(
          toCreate.map((m) =>
            setDoc(doc(db, 'users', user.uid, 'missions', m.id), {
              title: m.title,
              description: m.description,
              type: m.type,
              progress: 0,
              target: m.target,
              reward: m.reward,
              completed: false,
              deadline: m.deadline ?? null,
              claimed: false,
              periodKey: getPeriodKey(m.type),
            }, { merge: true })
          )
        );
      }
      setMissions(list);
    });
    return unsubscribe;
  }, [user]);

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'daily': return '#27ae60';
      case 'weekly': return '#f39c12';
      case 'monthly': return '#3498db';
      case 'special': return '#9b59b6';
      default: return '#95a5a6';
    }
  };

  const getProgressPercentage = (progress: number, target: number) => {
    return Math.min((progress / target) * 100, 100);
  };

  const getDaysLeftInWeek = (now: Date) => {
    const day = now.getDay(); // 0=Sun ... 6=Sat
    const daysLeft = (7 - day) % 7; // days until Sunday
    return daysLeft;
  };

  const getDaysLeftInMonth = (now: Date) => {
    const year = now.getFullYear();
    const month = now.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return Math.max(0, lastDay - now.getDate());
  };

  const getDaysLeftInYear = (now: Date) => {
    const end = new Date(now.getFullYear(), 11, 31);
    const oneDay = 24 * 60 * 60 * 1000;
    return Math.max(0, Math.ceil((end.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / oneDay));
  };

  const getDeadlineText = (mission: Mission) => {
    const now = new Date();
    if (mission.type === 'weekly') {
      const days = getDaysLeftInWeek(now);
      return days === 0 ? 'Ends today' : `${days} day${days === 1 ? '' : 's'} left`;
    }
    if (mission.type === 'monthly') {
      const days = getDaysLeftInMonth(now);
      return days === 0 ? 'Ends today' : `${days} day${days === 1 ? '' : 's'} left`;
    }
    // Treat special as yearly for deadline purposes
    if (mission.type === 'special') {
      const days = getDaysLeftInYear(now);
      return days === 0 ? 'Ends today' : `${days} day${days === 1 ? '' : 's'} left`;
    }
    return undefined;
  };

  const filteredMissions = missions.filter(mission => 
    selectedType === 'all' || mission.type === selectedType
  );

  const LEVEL_TABLE = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500]; // cumulative XP thresholds per level index

  const claimReward = (mission: Mission) => {
    Alert.alert(
      'Claim Reward',
      `Congratulations! You've completed "${mission.title}"!\n\nReward: ${mission.reward}`,
      [
        { text: 'Claim', onPress: async () => {
          if (!user) return;
          try {
            await updateDoc(doc(db, 'users', user.uid, 'missions', mission.id), { claimed: true });
            // Log recent activity
            try {
              await setDoc(doc(collection(db, 'users', user.uid, 'activity')), {
                type: 'mission_claim',
                title: 'Mission reward claimed',
                description: mission.title,
                createdAt: new Date(),
              });
            } catch {}
            // Parse XP from reward string like "100 XP + ..."
            const xpMatch = /([0-9]+)\s*XP/i.exec(mission.reward);
            const gained = xpMatch ? parseInt(xpMatch[1], 10) : 0;
            if (gained > 0) {
              const userRef = doc(db, 'users', user.uid);
              // Read current
              // @ts-ignore
              const snap = await (await import('firebase/firestore')).getDoc(userRef);
              const data: any = snap.exists() ? snap.data() : {};
              const currentXp = Number(data.xp ?? 0);
              const currentLevel = Number(data.level ?? 1);
              const newXp = currentXp + gained;
              // Determine new level based on thresholds
              let nextLevel = currentLevel;
              let nextThreshold = LEVEL_TABLE[Math.min(LEVEL_TABLE.length - 1, currentLevel)];
              // Expand thresholds if needed
              while (newXp >= nextThreshold && nextLevel < 99) {
                nextLevel += 1;
                nextThreshold = LEVEL_TABLE[nextLevel] ?? (LEVEL_TABLE[LEVEL_TABLE.length - 1] + (nextLevel - (LEVEL_TABLE.length - 1)) * 1000);
              }
              await updateDoc(userRef, { xp: newXp, level: nextLevel });
              // Activity + popup on level up
              if (nextLevel > currentLevel) {
                try {
                  await setDoc(doc(collection(db, 'users', user.uid, 'activity')), {
                    type: 'level_up',
                    title: `Level Up!`,
                    description: `You reached level ${nextLevel}`,
                    createdAt: new Date(),
                  });
                } catch {}
                Alert.alert('Level Up!', `You reached level ${nextLevel}!`);
              }
            }
            Alert.alert('Success', 'Reward claimed successfully!');
          } catch (e: any) {
            Alert.alert('Error', e?.message ?? 'Failed to claim reward');
          }
        }},
      ]
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Missions</Text>
        <Text style={styles.subtitle}>Complete challenges to earn rewards and level up</Text>
      </View>

      {/* Progress Overview */}
      <View style={styles.progressContainer}>
        <View style={styles.progressItem}>
          <Text style={styles.progressValue}>
            {missions.filter(m => m.type === 'daily' && m.completed).length}/{missions.filter(m => m.type === 'daily').length}
          </Text>
          <Text style={styles.progressLabel}>Daily Missions</Text>
        </View>
        <View style={styles.progressItem}>
          <Text style={styles.progressValue}>
            {missions.filter(m => m.type === 'weekly' && m.completed).length}/{missions.filter(m => m.type === 'weekly').length}
          </Text>
          <Text style={styles.progressLabel}>Weekly Missions</Text>
        </View>
        <View style={styles.progressItem}>
          <Text style={styles.progressValue}>
            {missions.filter(m => m.type === 'monthly' && m.completed).length}/{missions.filter(m => m.type === 'monthly').length}
          </Text>
          <Text style={styles.progressLabel}>Monthly Goal</Text>
        </View>
      </View>

      {/* Type Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterContainer}>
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
                styles.filterButtonText,
                selectedType === type && styles.filterButtonTextSelected,
              ]}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Missions List */}
      <View style={styles.missionsContainer}>
        {filteredMissions.map((mission) => (
          // @ts-ignore - key is a special React prop not in ViewProps typings
          <View key={mission.id} style={styles.missionCard}>
            <View style={styles.missionHeader}>
              <Text style={styles.missionTitle}>{mission.title}</Text>
              <View style={[styles.typeBadge, { backgroundColor: getTypeColor(mission.type) }]}>
                <Text style={styles.typeText}>{mission.type.toUpperCase()}</Text>
              </View>
            </View>

            <Text style={styles.missionDescription}>{mission.description}</Text>

            {/* Progress Bar */}
            <View style={styles.progressBarContainer}>
              <View style={styles.progressBarBackground}>
                <View 
                  style={[
                    styles.progressBarFill, 
                    { 
                      width: `${getProgressPercentage(mission.progress, mission.target)}%`,
                      backgroundColor: mission.completed ? '#27ae60' : getTypeColor(mission.type),
                    }
                  ]} 
                />
              </View>
              <Text style={styles.progressText}>
                {mission.progress}/{mission.target}
              </Text>
            </View>

            {/* Mission Info */}
            <View style={styles.missionInfo}>
              <View style={styles.rewardContainer}>
                <Text style={styles.rewardIcon}>🎁</Text>
                <Text style={styles.rewardText}>{mission.reward}</Text>
              </View>
              {(() => {
                const deadline = getDeadlineText(mission);
                return deadline ? (
                  <Text style={styles.deadlineText}>{deadline}</Text>
                ) : null;
              })()}
            </View>

            {/* Action Button */}
            {mission.completed && !mission.claimed ? (
              <TouchableOpacity 
                style={styles.claimButton}
                onPress={() => claimReward(mission)}
              >
                <Text style={styles.claimButtonText}>Claim Reward</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                style={styles.progressButton}
                onPress={() => navigation.navigate('Workouts')}
              >
                <Text style={styles.progressButtonText}>Continue Mission</Text>
              </TouchableOpacity>
            )}
          </View>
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
    backgroundColor: '#f39c12',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#fdebd0',
  },
  progressContainer: {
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
  progressItem: {
    flex: 1,
    alignItems: 'center',
  },
  progressValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 4,
  },
  progressLabel: {
    fontSize: 12,
    color: '#7f8c8d',
    textAlign: 'center',
  },
  filterContainer: {
    padding: 20,
    paddingTop: 10,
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
    backgroundColor: '#f39c12',
    borderColor: '#f39c12',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2c3e50',
  },
  filterButtonTextSelected: {
    color: '#ffffff',
  },
  missionsContainer: {
    padding: 20,
    paddingTop: 0,
  },
  missionCard: {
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
  missionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  missionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    flex: 1,
  },
  typeBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  typeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  missionDescription: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 12,
  },
  progressBarContainer: {
    marginBottom: 12,
  },
  progressBarBackground: {
    height: 8,
    backgroundColor: '#ecf0f1',
    borderRadius: 4,
    marginBottom: 4,
  },
  progressBarFill: {
    height: 8,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: '#7f8c8d',
    textAlign: 'right',
  },
  missionInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rewardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rewardIcon: {
    fontSize: 16,
    marginRight: 4,
  },
  rewardText: {
    fontSize: 12,
    color: '#27ae60',
    fontWeight: '600',
  },
  deadlineText: {
    fontSize: 12,
    color: '#e74c3c',
    fontWeight: '600',
  },
  claimButton: {
    backgroundColor: '#27ae60',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  claimButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  progressButton: {
    backgroundColor: '#f39c12',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  progressButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
