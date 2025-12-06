// @ts-nocheck
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

const { width } = Dimensions.get('window');

interface BattleScreenProps {
  navigation: any;
}

interface BattleChallenge {
  id: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'extreme';
  duration: string;
  reward: string;
  participants: number;
  type: 'solo' | 'multiplayer' | 'boss';
}

export default function BattleScreen({ navigation }: BattleScreenProps) {
  const { user } = useAuth();
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [level, setLevel] = useState<number>(1);
  const [xp, setXp] = useState<number>(0);
  const [wins, setWins] = useState<number>(0);
  const [losses, setLosses] = useState<number>(0);

  // New: energy state so we can show latest value (optional, but useful)
  const [energy, setEnergy] = useState<number>(0);
  const [maxEnergy, setMaxEnergy] = useState<number>(25);

  const LEVEL_TABLE = useMemo(
    () => [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500],
    []
  );

  const nextThreshold =
    LEVEL_TABLE[Math.min(level, LEVEL_TABLE.length - 1)] ??
    LEVEL_TABLE[LEVEL_TABLE.length - 1] +
      (level - (LEVEL_TABLE.length - 1)) * 1000;
  const prevThreshold =
    LEVEL_TABLE[Math.min(level - 1, LEVEL_TABLE.length - 1)] ?? 0;
  const xpInLevel = Math.max(0, xp - prevThreshold);
  const xpToLevel = Math.max(1, nextThreshold - prevThreshold);
  const xpPct = Math.min(
    100,
    Math.max(0, Math.round((xpInLevel / xpToLevel) * 100))
  );

  const difficulties = ['all', 'easy', 'medium', 'hard', 'extreme'];
  const types = ['all', 'solo', 'multiplayer', 'boss'];

  const challenges: BattleChallenge[] = [
    {
      id: '1',
      title: 'Daily Cardio Challenge',
      description: 'Complete 30 minutes of cardio exercise',
      difficulty: 'easy',
      duration: '30 min',
      reward: '100 XP + Energy Drink',
      participants: 1247,
      type: 'solo',
    },
    {
      id: '2',
      title: 'Squat Master',
      description: 'Complete 100 squats in one session',
      difficulty: 'medium',
      duration: '45 min',
      reward: '250 XP + Protein Shake',
      participants: 892,
      type: 'solo',
    },
    {
      id: '3',
      title: 'Team Workout Battle',
      description: 'Compete with friends in a group workout',
      difficulty: 'medium',
      duration: '60 min',
      reward: '500 XP + Team Badge',
      participants: 156,
      type: 'multiplayer',
    },
    {
      id: '4',
      title: 'Iron Dragon Boss',
      description: 'Defeat the legendary Iron Dragon workout',
      difficulty: 'extreme',
      duration: '90 min',
      reward: '1000 XP + Legendary Equipment',
      participants: 23,
      type: 'boss',
    },
    {
      id: '5',
      title: 'Marathon Challenge',
      description: 'Run 10km without stopping',
      difficulty: 'hard',
      duration: '60 min',
      reward: '750 XP + Marathon Badge',
      participants: 67,
      type: 'solo',
    },
  ];

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy':
        return '#1b45d7';
      case 'medium':
        return '#021fa0';
      case 'hard':
        return '#132a73';
      case 'extreme':
        return '#19327f';
      default:
        return '#b0c4ff';
    }
  };

  // Energy cost per challenge based on difficulty
  const getEnergyCost = (difficulty: BattleChallenge['difficulty']) => {
    switch (difficulty) {
      case 'easy':
        return 5;
      case 'medium':
        return 10;
      case 'hard':
        return 15;
      case 'extreme':
        return 20;
      default:
        return 5;
    }
  };

  const filteredChallenges = challenges.filter((challenge) => {
    const matchesDifficulty =
      selectedDifficulty === 'all' || challenge.difficulty === selectedDifficulty;
    const matchesType =
      selectedType === 'all' || challenge.type === selectedType;
    return matchesDifficulty && matchesType;
  });

  useEffect(() => {
    if (!user) {
      setLevel(1);
      setXp(0);
      setWins(0);
      setLosses(0);
      setEnergy(0);
      setMaxEnergy(25);
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, (snap) => {
      const data: any = snap.data() || {};
      setLevel(Number(data.level ?? 1));
      setXp(Number(data.xp ?? 0));
      setWins(Number(data.wins ?? 0));
      setLosses(Number(data.losses ?? 0));

      //keep local energy in sync with HUD/user doc
      setEnergy(Number(data.energy ?? 0));
      setMaxEnergy(Number(data.maxEnergy ?? 25));
    });

    return unsubscribe;
  }, [user]);

  //actually consume energy and then navigate
  const consumeEnergyAndStart = async (challenge: BattleChallenge) => {
    if (!user) return;

    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(db, 'users', user.uid);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('User data not found');

        const data: any = snap.data() || {};
        const currentEnergy = Number(data.energy ?? 0);
        const cost = getEnergyCost(challenge.difficulty);

        if (currentEnergy < cost) {
          throw new Error(
            `Not enough energy. Required: ${cost}, you have: ${currentEnergy}.`
          );
        }

        tx.update(ref, {
          energy: currentEnergy - cost,
        });
      });

      // If transaction succeeds, go to Workouts screen with this challenge
      navigation.navigate('Workouts', { challenge });
    } catch (err: any) {
      Alert.alert(
        'Cannot start battle',
        err?.message || 'You do not have enough energy to start this battle.'
      );
    }
  };

  const startChallenge = (challenge: BattleChallenge) => {
    const cost = getEnergyCost(challenge.difficulty);

    Alert.alert(
      'Start Challenge',
      `Are you ready to start "${challenge.title}"?\n\nDuration: ${challenge.duration}\nReward: ${challenge.reward}\nEnergy Cost: ${cost}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start Battle!',
          onPress: () => {
            // run transaction to consume energy
            consumeEnergyAndStart(challenge);
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Battle Arena</Text>
        <Text style={styles.subtitle}>
          Challenge yourself and compete with others
        </Text>
      </View>

      {/* Player Stats */}
      <View style={styles.statsContainer}>
        <View className="statItem" style={styles.statItem}>
          <Text style={styles.statValue}>{level}</Text>
          <Text style={styles.statLabel}>Level</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{xp}</Text>
          <Text style={styles.statLabel}>XP</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{wins}</Text>
          <Text style={styles.statLabel}>Wins</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{losses}</Text>
          <Text style={styles.statLabel}>Losses</Text>
        </View>
      </View>


      <View style={{ paddingHorizontal: 20, marginTop: 8 }}>
        <Text style={{ color: '#b0c4ff' }}>Energy: {energy} / {maxEnergy}</Text>
      </View>

      {/* XP Progress */}
      <View style={{ paddingHorizontal: 20, marginTop: -10 }}>
        <Text style={{ color: '#b0c4ff', marginBottom: 6 }}>
          Progress to next level ({xpInLevel}/{xpToLevel})
        </Text>
        <View style={{ backgroundColor: '#19327f', height: 10, borderRadius: 6 }}>
          <View
            style={{
              width: `${xpPct}%`,
              height: 10,
              backgroundColor: '#1b45d7',
              borderRadius: 6,
            }}
          />
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterRow}
        >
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
                  selectedDifficulty === difficulty &&
                    styles.filterButtonTextSelected,
                ]}
              >
                {difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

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
                  styles.filterButtonText,
                  selectedType === type && styles.filterButtonTextSelected,
                ]}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Challenges List */}
      <View style={styles.challengesContainer}>
        <Text style={styles.sectionTitle}>Available Challenges</Text>
        {filteredChallenges.map((challenge) => (
          <TouchableOpacity
            key={challenge.id}
            style={styles.challengeCard}
            onPress={() => startChallenge(challenge)}
          >
            <View style={styles.challengeHeader}>
              <Text style={styles.challengeTitle}>{challenge.title}</Text>
              <View
                style={[
                  styles.difficultyBadge,
                  { backgroundColor: getDifficultyColor(challenge.difficulty) },
                ]}
              >
                <Text style={styles.difficultyText}>
                  {challenge.difficulty.toUpperCase()}
                </Text>
              </View>
            </View>

            <Text style={styles.challengeDescription}>
              {challenge.description}
            </Text>

            <View style={styles.challengeInfo}>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>⏱️</Text>
                <Text style={styles.infoText}>{challenge.duration}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>👥</Text>
                <Text style={styles.infoText}>{challenge.participants}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoIcon}>🏆</Text>
                <Text style={styles.infoText}>{challenge.type}</Text>
              </View>
            </View>

            <View style={styles.rewardContainer}>
              <Text style={styles.rewardText}>
                Reward: {challenge.reward}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.startButton}
              onPress={() => startChallenge(challenge)}
            >
              <Text style={styles.startButtonText}>Start Battle</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1543' },
  header: { padding: 20, paddingTop: 40, backgroundColor: '#132a73' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  subtitle: { fontSize: 16, color: '#b0c4ff' },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: '#132a73',
    marginHorizontal: 20,
    marginTop: -10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#b0c4ff' },
  filtersContainer: { padding: 20, paddingTop: 10 },
  filterRow: { marginBottom: 10 },
  filterButton: {
    backgroundColor: '#132a73',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  filterButtonSelected: { backgroundColor: '#1b45d7', borderColor: '#1b45d7' },
  filterButtonText: { fontSize: 14, fontWeight: '500', color: '#b0c4ff' },
  filterButtonTextSelected: { color: '#ffffff' },
  challengesContainer: { padding: 20, paddingTop: 0 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 16,
  },
  challengeCard: {
    backgroundColor: '#132a73',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  challengeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  challengeTitle: { fontSize: 18, fontWeight: 'bold', color: '#ffffff', flex: 1 },
  difficultyBadge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  difficultyText: { fontSize: 10, fontWeight: 'bold', color: '#ffffff' },
  challengeDescription: { fontSize: 14, color: '#b0c4ff', marginBottom: 12 },
  challengeInfo: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  infoItem: { flexDirection: 'row', alignItems: 'center' },
  infoIcon: { fontSize: 16, marginRight: 4 },
  infoText: { fontSize: 12, color: '#b0c4ff' },
  rewardContainer: {
    backgroundColor: '#0a1543',
    borderRadius: 8,
    padding: 8,
    marginBottom: 12,
  },
  rewardText: { fontSize: 12, color: '#b0c4ff', fontWeight: '600' },
  startButton: {
    backgroundColor: '#1b45d7',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  startButtonText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
});
