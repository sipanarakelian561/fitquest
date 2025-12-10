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
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  addDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import { sendNotification } from '../services/Notifications';

const { width } = Dimensions.get('window');

export default function BattleScreen() {
  const { user } = useAuth();
  const [level, setLevel] = useState(1);
  const [xp, setXp] = useState(0);
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [userProfile, setUserProfile] = useState<any | null>(null);
  const [opponents, setOpponents] = useState<any[]>([]);
  const [currentBattle, setCurrentBattle] = useState<any | null>(null);
  const [loadingBattle, setLoadingBattle] = useState(false);
  const [equippedItems, setEquippedItems] = useState<any[]>([]);
  const [equipBonus, setEquipBonus] = useState({
    strength: 0,
    stamina: 0,
    endurance: 0,
    agility: 0,
    hp: 0,
  });
  const [activeOpponentIds, setActiveOpponentIds] = useState<string[]>([]);

  //added energy state so we can show latest value (optional, but useful)
  const [energy, setEnergy] = useState<number>(0);
  const [maxEnergy, setMaxEnergy] = useState<number>(25);

  const LEVEL_TABLE = useMemo(
    () => [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500],
    [],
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

  // Subscribe to this user's profile and core stats
  useEffect(() => {
    if (!user) {
      setLevel(1);
      setXp(0);
      setWins(0);
      setLosses(0);
      setEnergy(0);
      setMaxEnergy(25);
      setUserProfile(null);
      setEquippedItems([]);
      setEquipBonus({ strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 });
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, (snap) => {
      const data: any = snap.data() || {};
      setUserProfile(data);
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
  // Load equipped inventory and show how much it buffs the player
  useEffect(() => {
    if (!user) {
      setEquippedItems([]);
      setEquipBonus({ strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 });
      return;
    }
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'users', user.uid, 'inventory'));
        const items: any[] = [];
        let bonus = { strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 };

        snap.forEach((docSnap) => {
          const d: any = docSnap.data() || {};
          if (!d.equipped) return;
          const name = (d.name || '').toLowerCase();
          items.push({ id: docSnap.id, ...d });

          if (name.includes('swift boots')) {
            bonus.agility += 3;
            bonus.stamina += 2;
          } else if (name.includes('training gloves')) {
            bonus.strength += 4;
          } else if (name.includes('steel sword')) {
            bonus.strength += 5;
          } else if (name.includes('quickstrike dagger')) {
            bonus.agility += 4;
            bonus.strength += 1;
          } else if (name.includes('endurance band')) {
            bonus.endurance += 4;
            bonus.stamina += 2;
          } else if (name.includes('hydration pack')) {
            bonus.hp += 15;
            bonus.endurance += 1;
          } else if (name.includes('power amulet')) {
            bonus.strength += 2;
            bonus.stamina += 2;
          } else if (name.includes('streak emblem')) {
            bonus.strength += 1;
            bonus.stamina += 1;
            bonus.endurance += 1;
            bonus.agility += 1;
          } else if (name.includes('resolution relic')) {
            bonus.strength += 3;
            bonus.stamina += 3;
            bonus.endurance += 3;
            bonus.agility += 3;
            bonus.hp += 25;
          } else if (name.includes('battle charm')) {
            bonus.strength += 2;
            bonus.agility += 2;
          }
        });

        setEquippedItems(items);
        setEquipBonus(bonus);
      } catch {
        setEquippedItems([]);
        setEquipBonus({ strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 });
      }
    })();
  }, [user]);

  // Load other users as potential opponents
  useEffect(() => {
    if (!user) {
      setOpponents([]);
      return;
    }
    const qOpponents = query(collection(db, 'users'));
    const unsub = onSnapshot(qOpponents, (snap) => {
      const list: any[] = [];
      snap.forEach((docSnap) => {
        if (docSnap.id === user.uid) return;
        const data: any = docSnap.data() || {};
        list.push({
          uid: docSnap.id,
          firstName: data.firstName || 'Player',
          lastName: data.lastName || '',
          level: Number(data.level ?? 1),
          fitnessGoal: data.fitnessGoal || 'General Fitness',
        });
      });
      setOpponents(list);
    });
    return unsub;
  }, [user]);

  // Subscribe to any battles that involve this user
  useEffect(() => {
    if (!user) {
      setCurrentBattle(null);
      setActiveOpponentIds([]);
      return;
    }
    let previousTurnUid: string | null = null;
    const qBattles = query(
      collection(db, 'battles'),
      where('participantUids', 'array-contains', user.uid),
    );
    const unsub = onSnapshot(qBattles, (snap) => {
      let active: any | null = null;
      const activeOpps: string[] = [];
      snap.forEach((d) => {
        const data: any = d.data();
        // Track all active battles to prevent duplicate challenges
        if (data.status === 'active' && Array.isArray(data.participantUids)) {
          const otherUid = data.participantUids.find((uid: string) => uid !== user.uid);
          if (otherUid) activeOpps.push(otherUid);
        }

        if (!active) {
          active = { id: d.id, ...data };
        } else if (data.status === 'active' && active.status !== 'active') {
          active = { id: d.id, ...data };
        }
      });
      
      // Check if it's now the user's turn (wasn't before)
      if (active && active.status === 'active' && active.turnUid === user.uid) {
        if (previousTurnUid !== user.uid && previousTurnUid !== null) {
          // Turn just changed to user
          const oppUid = active.attackerUid === user.uid ? active.defenderUid : active.attackerUid;
          const opp = active.players?.[oppUid];
          const opponentName = opp?.displayName || 'Opponent';
          sendNotification(
            'Your Turn!',
            `It's your turn in battle against ${opponentName}. Make your move!`
          );
        }
      }
      
      previousTurnUid = active?.turnUid || null;
      setCurrentBattle(active);
      setActiveOpponentIds(activeOpps);
    });
    return unsub;
  }, [user]);

  // Derive base battle stats from profile, workouts, and quests
  const deriveBattleStats = (profile: any | null) => {
    const lvl = Number(profile?.level ?? level ?? 1);
    const goal = profile?.fitnessGoal || 'General Fitness';

    // Base attributes scale lightly with level
    const base = 5 + lvl;
    let strength = base;
    let stamina = base;
    let endurance = base;
    let agility = base;

    // Specialize by fitness goal
    switch (goal) {
      case 'Weight Loss':
        endurance += 4;
        stamina += 3;
        break;
      case 'Muscle Gain':
        strength += 5;
        stamina += 2;
        break;
      case 'General Fitness':
        strength += 2;
        stamina += 2;
        endurance += 2;
        agility += 2;
        break;
      case 'Endurance Training':
        endurance += 6;
        stamina += 3;
        break;
      case 'Strength Training':
        strength += 6;
        endurance += 1;
        break;
      default:
        break;
    }

    // Workouts-based bonuses (future-friendly: uses fields if they exist)
    const workoutsCompleted = Number(profile?.workoutsCompleted ?? 0);
    const enduranceScore = Number(profile?.enduranceScore ?? 0);
    const strengthScore = Number(profile?.strengthScore ?? 0);

    strength += Math.floor(strengthScore / 10);
    stamina += Math.floor(workoutsCompleted / 5);
    endurance += Math.floor(enduranceScore / 10);

    // Daily quest buff (from QuestModal / quests system)
    const questBuff =
      typeof profile?.questBuffMultiplier === 'number'
        ? profile.questBuffMultiplier
        : 1;

    strength = Math.max(1, Math.round(strength * questBuff));
    stamina = Math.max(1, Math.round(stamina * questBuff));
    endurance = Math.max(1, Math.round(endurance * questBuff));
    agility = Math.max(1, Math.round(agility * questBuff));

    const maxHp = Math.max(
      10,
      Math.round((50 + lvl * 10 + endurance * 2) * questBuff),
    );

    return { strength, stamina, endurance, agility, hp: maxHp, maxHp, level: lvl };
  };

  // Compute equipment bonuses from the inventory of a player
  const getEquippedBattleBonuses = async (uid: string) => {
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'inventory'));
      let bonus = { strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 };
      snap.forEach((docSnap) => {
        const d: any = docSnap.data() || {};
        if (!d.equipped) return;
        const name = (d.name || '').toLowerCase();

        if (name.includes('swift boots')) {
          bonus.agility += 3;
          bonus.stamina += 2;
        } else if (name.includes('training gloves')) {
          bonus.strength += 4;
        } else if (name.includes('steel sword')) {
          bonus.strength += 5;
        } else if (name.includes('quickstrike dagger')) {
          bonus.agility += 4;
          bonus.strength += 1;
        } else if (name.includes('endurance band')) {
          bonus.endurance += 4;
          bonus.stamina += 2;
        } else if (name.includes('hydration pack')) {
          bonus.hp += 15;
          bonus.endurance += 1;
        } else if (name.includes('power amulet')) {
          bonus.strength += 2;
          bonus.stamina += 2;
        } else if (name.includes('streak emblem')) {
          bonus.strength += 1;
          bonus.stamina += 1;
          bonus.endurance += 1;
          bonus.agility += 1;
        } else if (name.includes('resolution relic')) {
          bonus.strength += 3;
          bonus.stamina += 3;
          bonus.endurance += 3;
          bonus.agility += 3;
          bonus.hp += 25;
        } else if (name.includes('battle charm')) {
          bonus.strength += 2;
          bonus.agility += 2;
        }
      });
      return bonus;
    } catch {
      return { strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 };
    }
  };

  // Create a new battle document when challenging an opponent
  const createBattle = async (opponent: any) => {
    if (!user || !userProfile) return;
    if (activeOpponentIds.includes(opponent.uid)) {
      Alert.alert(
        'Battle already in progress',
        'You already have an active battle with this player. Finish that battle before starting another.',
      );
      return;
    }
    setLoadingBattle(true);
    try {
      const baseMyStats = deriveBattleStats(userProfile);

      const opponentRef = doc(db, 'users', opponent.uid);
      const opponentSnap = await getDoc(opponentRef);
      const opponentProfile = opponentSnap.exists() ? opponentSnap.data() : opponent;
      const baseOppStats = deriveBattleStats(opponentProfile);

      const [myBonus, oppBonus] = await Promise.all([
        getEquippedBattleBonuses(user.uid),
        getEquippedBattleBonuses(opponent.uid),
      ]);

      const myStats = {
        ...baseMyStats,
        strength: baseMyStats.strength + myBonus.strength,
        stamina: baseMyStats.stamina + myBonus.stamina,
        endurance: baseMyStats.endurance + myBonus.endurance,
        agility: baseMyStats.agility + myBonus.agility,
        maxHp: baseMyStats.maxHp + myBonus.hp,
        hp: baseMyStats.maxHp + myBonus.hp,
      };

      const oppStats = {
        ...baseOppStats,
        strength: baseOppStats.strength + oppBonus.strength,
        stamina: baseOppStats.stamina + oppBonus.stamina,
        endurance: baseOppStats.endurance + oppBonus.endurance,
        agility: baseOppStats.agility + oppBonus.agility,
        maxHp: baseOppStats.maxHp + oppBonus.hp,
        hp: baseOppStats.maxHp + oppBonus.hp,
      };

      await addDoc(collection(db, 'battles'), {
        status: 'active',
        participantUids: [user.uid, opponent.uid],
        attackerUid: user.uid,
        defenderUid: opponent.uid,
        turnUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        winnerUid: null,
        lastAction: null,
        players: {
          [user.uid]: {
            uid: user.uid,
            displayName:
              `${userProfile.firstName || 'You'} ${userProfile.lastName || ''}`.trim(),
            fitnessGoal: userProfile.fitnessGoal || 'General Fitness',
            ...myStats,
          },
          [opponent.uid]: {
            uid: opponent.uid,
            displayName:
              `${opponentProfile.firstName || opponent.firstName || 'Opponent'} ${
                opponentProfile.lastName || opponent.lastName || ''
              }`.trim(),
            fitnessGoal:
              opponentProfile.fitnessGoal || opponent.fitnessGoal || 'General Fitness',
            ...oppStats,
          },
        },
      });
    } catch (e) {
      Alert.alert('Error', 'Failed to create battle. Please try again.');
    } finally {
      setLoadingBattle(false);
    }
  };

  const getMyAndOpponent = () => {
    if (!user || !currentBattle?.players) return { me: null, opp: null, oppUid: null };
    const me = currentBattle.players[user.uid];
    const oppUid =
      currentBattle.attackerUid === user.uid
        ? currentBattle.defenderUid
        : currentBattle.attackerUid;
    const opp = currentBattle.players[oppUid];
    return { me, opp, oppUid };
  };

  const isMyTurn =
    !!user &&
    !!currentBattle &&
    currentBattle.turnUid === user.uid &&
    currentBattle.status === 'active';

  // Perform a turn: attack or defend
  const performTurn = async (action: 'attack' | 'defend') => {
    if (!user || !currentBattle || !isMyTurn) return;
    const { me, opp, oppUid } = getMyAndOpponent();
    if (!me || !opp || !oppUid) return;

    const battleRef = doc(db, 'battles', currentBattle.id);

    if (action === 'attack') {
      const baseDamage = 5 + me.strength;
      const mitigation = Math.max(0, Math.floor(opp.stamina * 0.5));
      let damage = Math.max(1, baseDamage - mitigation);

      // Small random variance like Pokémon crits
      damage = Math.round(damage * (0.85 + Math.random() * 0.3));

      const newHp = Math.max(0, opp.hp - damage);
      const status = newHp <= 0 ? 'completed' : 'active';
      const nextTurnUid = newHp <= 0 ? null : oppUid;

      await updateDoc(battleRef, {
        [`players.${oppUid}.hp`]: newHp,
        status,
        turnUid: nextTurnUid,
        winnerUid: newHp <= 0 ? user.uid : null,
        lastAction: {
          type: 'attack',
          actorUid: user.uid,
          targetUid: oppUid,
          damage,
          createdAt: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      });

      if (newHp <= 0) {
        // Winner reward: XP + a rare item
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          const data: any = snap.exists() ? snap.data() : {};
          const currentXp = Number(data.xp ?? 0);
          const currentWins = Number(data.battleWins ?? 0);
          await updateDoc(userRef, {
            xp: currentXp + 150,
            battleWins: currentWins + 1,
          });

          const invRef = collection(db, 'users', user.uid, 'inventory');
          await addDoc(invRef, {
            name: 'Battle Charm',
            category: 'special',
            rarity: 'rare',
            quantity: 1,
            description: 'A rare charm earned from victory in the arena.',
            equipped: false,
            createdAt: serverTimestamp(),
          });
        } catch {
          // ignore reward errors
        }
      }
    } else {
      // Defend: small self-heal and shift turn
      const heal = Math.max(2, Math.floor(me.endurance * 0.5));
      const newHp = Math.min(me.maxHp, me.hp + heal);
      await updateDoc(battleRef, {
        [`players.${user.uid}.hp`]: newHp,
        turnUid: oppUid,
        lastAction: {
          type: 'defend',
          actorUid: user.uid,
          targetUid: oppUid,
          heal,
          createdAt: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      });
    }
  };

  const renderBattleStatus = () => {
    if (!currentBattle) {
      return (
        <View style={styles.noBattleCard}>
          <Text style={styles.noBattleTitle}>No active battle</Text>
          <Text style={styles.noBattleText}>
            Challenge another player from the list below to start a fight.
          </Text>
        </View>
      );
    }

    const { me, opp } = getMyAndOpponent();
    if (!me || !opp) return null;

    const last = currentBattle.lastAction;
    const youAreWinner =
      currentBattle.status === 'completed' &&
      currentBattle.winnerUid &&
      user &&
      currentBattle.winnerUid === user.uid;

    return (
      <View style={styles.battleCard}>
        <Text style={styles.battleTitle}>Current Battle</Text>
        <View style={styles.fightersRow}>
          <View style={styles.fighterBox}>
            <Text style={styles.fighterName}>{me.displayName || 'You'}</Text>
            <Text style={styles.fighterSub}>
              HP {me.hp}/{me.maxHp}
            </Text>
            <Text style={styles.fighterSub}>
              STR {me.strength} • STA {me.stamina}
            </Text>
            <Text style={styles.fighterSub}>
              END {me.endurance} • AGI {me.agility}
            </Text>
          </View>
          <View style={styles.vsBadge}>
            <Text style={styles.vsText}>VS</Text>
          </View>
          <View style={styles.fighterBox}>
            <Text style={styles.fighterName}>{opp.displayName || 'Opponent'}</Text>
            <Text style={styles.fighterSub}>
              HP {opp.hp}/{opp.maxHp}
            </Text>
            <Text style={styles.fighterSub}>
              STR {opp.strength} • STA {opp.stamina}
            </Text>
            <Text style={styles.fighterSub}>
              END {opp.endurance} • AGI {opp.agility}
            </Text>
          </View>
        </View>

        {/* On-screen log like Pokémon battle text */}
        {last && (
          <View style={styles.logBox}>
            <Text style={styles.logTitle}>Last move</Text>
            {last.type === 'attack' ? (
              <Text style={styles.logText}>
                {last.actorUid === user?.uid ? 'You' : 'Opponent'} attacked and dealt{' '}
                {last.damage} damage!
              </Text>
            ) : (
              <Text style={styles.logText}>
                {last.actorUid === user?.uid ? 'You' : 'Opponent'} defended and recovered{' '}
                {last.heal} HP.
              </Text>
            )}
          </View>
        )}

        {currentBattle.status === 'completed' ? (
          <Text style={styles.battleResult}>
            {youAreWinner ? 'You won the battle! 🎉' : 'You were defeated this time.'}
          </Text>
        ) : (
          <Text style={styles.turnText}>
            {isMyTurn ? 'Your turn – choose an action.' : 'Waiting for opponent...'}
          </Text>
        )}

        {currentBattle.status === 'active' && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[
                styles.actionButton,
                { backgroundColor: isMyTurn ? '#1b45d7' : '#19327f' },
              ]}
              onPress={() => isMyTurn && performTurn('attack')}
              disabled={!isMyTurn}
            >
              <Text style={styles.actionButtonText}>Attack</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionButton,
                { backgroundColor: isMyTurn ? '#021fa0' : '#19327f' },
              ]}
              onPress={() => isMyTurn && performTurn('defend')}
              disabled={!isMyTurn}
            >
              <Text style={styles.actionButtonText}>Defend</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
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
          <Text style={styles.statLabel}>Arena Wins</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{losses}</Text>
          <Text style={styles.statLabel}>Arena Losses</Text>
        </View>
      </View>


      <View style={{ paddingHorizontal: 20, marginTop: 8 }}>
        <Text style={{ color: '#b0c4ff' }}>Energy: {energy} / {maxEnergy}</Text>
      </View>

      {/* XP Progress */}
      <View style={{ paddingHorizontal: 20, marginTop: 12, marginBottom: 8 }}>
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
      {/* Daily Quest Buff / Penalty */}
      {hasQuestBuff && (
        <View style={styles.questBuffContainer}>
          <Text
            style={[
              styles.questBuffText,
              questBuffPercent > 0 ? styles.questBuffPositive : styles.questBuffNegative,
            ]}
          >
            {questBuffPercent > 0
              ? `Daily Quest Buff: +${questBuffPercent}% to all battle stats today.`
              : `Daily Quest Penalty: ${questBuffPercent}% to all battle stats today.`}
          </Text>
        </View>
      )}

      {/* Active Gear & Bonuses */}
      <View style={styles.gearContainer}>
        <Text style={styles.sectionTitle}>Active Gear</Text>
        {equippedItems.length === 0 ? (
          <Text style={styles.emptyText}>
            No items equipped. Complete missions to earn powerful battle gear.
          </Text>
        ) : (
          <>
            <View style={styles.gearBonusRow}>
              <Text style={styles.gearBonusText}>
                Total bonuses:{' '}
                <Text style={styles.gearBonusHighlight}>
                  {equipBonus.strength !== 0 && `STR +${equipBonus.strength} `}
                  {equipBonus.stamina !== 0 && `STA +${equipBonus.stamina} `}
                  {equipBonus.endurance !== 0 && `END +${equipBonus.endurance} `}
                  {equipBonus.agility !== 0 && `AGI +${equipBonus.agility} `}
                  {equipBonus.hp !== 0 && `HP +${equipBonus.hp}`}
                </Text>
              </Text>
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
            {equippedItems.map((item) => (
              <View key={item.id} style={styles.gearItemRow}>
                <Text style={styles.gearItemName}>{item.name}</Text>
                {item.rarity && (
                  <Text style={styles.gearItemRarity}>
                    {String(item.rarity).toUpperCase()}
                  </Text>
                )}
              </View>
            ))}
          </>
        )}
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
      {/* Current Battle */}
      <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
        {renderBattleStatus()}
      </View>

      {/* Opponents List */}
      <View style={styles.opponentList}>
        <Text style={styles.sectionTitle}>Available Opponents</Text>
        {opponents.length === 0 && (
          <Text style={styles.emptyText}>
            No other players found yet. Invite a friend to join FitQuest!
          </Text>
        )}
        {opponents.map((opp) => (
          <View key={opp.uid} style={styles.opponentCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.opponentName}>
                {(opp.firstName || 'Player') + (opp.lastName ? ` ${opp.lastName}` : '')}
              </Text>
              <Text style={styles.opponentSub}>
                Lv {opp.level} • Goal: {opp.fitnessGoal}
              </Text>
            </View>
            {activeOpponentIds.includes(opp.uid) ? (
              <View style={[styles.challengeButton, { backgroundColor: '#19327f' }]}>
                <Text style={styles.challengeButtonText}>In Battle</Text>
              </View>
            ) : (
            <TouchableOpacity
              style={styles.challengeButton}
              disabled={loadingBattle}
              onPress={() =>
                Alert.alert(
                  'Challenge Player',
                  `Challenge ${opp.firstName || 'this player'} to a fight?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Challenge', onPress: () => createBattle(opp) },
                  ],
                )
              }
            >
              <Text style={styles.challengeButtonText}>
                {loadingBattle ? '...' : 'Challenge'}
              </Text>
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
  title: { fontSize: 28, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  subtitle: { fontSize: 16, color: '#b0c4ff' },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#132a73',
    marginHorizontal: 20,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#b0c4ff' },
  questBuffContainer: {
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  questBuffText: {
    fontSize: 13,
    textAlign: 'center',
  },
  questBuffPositive: {
    color: '#4ade80',
  },
  questBuffNegative: {
    color: '#ff6b6b',
  },
  noBattleCard: {
    backgroundColor: '#132a73',
    borderRadius: 12,
    padding: 16,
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
  noBattleTitle: { fontSize: 18, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  noBattleText: { fontSize: 14, color: '#b0c4ff' },
  battleCard: {
    backgroundColor: '#132a73',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  battleTitle: { fontSize: 18, fontWeight: 'bold', color: '#ffffff', marginBottom: 8 },
  fightersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  fighterBox: {
    flex: 1,
    backgroundColor: '#0a1543',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  fighterName: { fontSize: 16, fontWeight: 'bold', color: '#ffffff', marginBottom: 4 },
  fighterSub: { fontSize: 12, color: '#b0c4ff' },
  vsBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1b45d7',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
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
  vsText: { color: '#ffffff', fontWeight: 'bold' },
  logBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#0a1543',
    borderWidth: 1,
    borderColor: '#19327f',
  },
  logTitle: { fontSize: 12, color: '#b0c4ff', marginBottom: 4, fontWeight: '600' },
  logText: { fontSize: 13, color: '#ffffff' },
  battleResult: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '600',
    color: '#f5a623',
    textAlign: 'center',
  },
  turnText: {
    marginTop: 8,
    fontSize: 13,
    color: '#b0c4ff',
    textAlign: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  actionButton: {
    flex: 1,
    marginHorizontal: 4,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionButtonText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  opponentList: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 30 },
  sectionTitle: { fontSize: 20, fontWeight: 'bold', color: '#ffffff', marginBottom: 12 },
  emptyText: { fontSize: 14, color: '#b0c4ff' },
  opponentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#132a73',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  opponentName: { fontSize: 16, fontWeight: 'bold', color: '#ffffff' },
  opponentSub: { fontSize: 13, color: '#b0c4ff', marginTop: 2 },
  challengeButton: {
    backgroundColor: '#1b45d7',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  challengeButtonText: { color: '#ffffff', fontWeight: '600', fontSize: 14 },
  gearContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  gearBonusRow: {
    backgroundColor: '#132a73',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#19327f',
    marginBottom: 8,
  },
  gearBonusText: {
    fontSize: 13,
    color: '#b0c4ff',
  },
  gearBonusHighlight: {
    color: '#4ade80',
    fontWeight: '600',
  },
  gearItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  gearItemName: {
    fontSize: 13,
    color: '#ffffff',
  },
  gearItemRarity: {
    fontSize: 11,
    color: '#f5a623',
    fontWeight: '600',
  },
});
