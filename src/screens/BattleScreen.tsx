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
import { useNavigation } from '@react-navigation/native';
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
  deleteDoc,
  serverTimestamp,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import { sendNotification } from '../services/Notifications';
import { regenerateEnergy, initializeEnergy, consumeEnergy } from '../services/Energy';

const { width } = Dimensions.get('window');

export default function BattleScreen() {
  const { user } = useAuth();
  const navigation = useNavigation();
  const [level, setLevel] = useState(1);
  const [xp, setXp] = useState(0);
  const [xpToNext, setXpToNext] = useState(1000);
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
  const [allInventoryItems, setAllInventoryItems] = useState<any[]>([]);

  //added energy state so we can show latest value (optional, but useful)
  const [energy, setEnergy] = useState<number>(0);
  const [maxEnergy, setMaxEnergy] = useState<number>(25);

  // Calculate progress percentage matching HUD logic
  const progress = useMemo(() => {
    if (!xpToNext || xpToNext <= 0) return 0;
    const p = Math.max(0, Math.min(1, xp / xpToNext));
    return p;
  }, [xp, xpToNext]);


  // Quest buff/penalty from daily quest system (10% increase, lasts 2 hours)
  const questBuffMultiplier = useMemo(() => {
    if (!userProfile) return 1;
    
    const multiplier = typeof userProfile.questBuffMultiplier === 'number' ? userProfile.questBuffMultiplier : 1;
    const buffAppliedAt = userProfile.questBuffAppliedAt;
    
    // Check if buff has expired (2 hours = 7200000 ms)
    if (multiplier === 1.1 && buffAppliedAt) {
      const now = Date.now();
      const buffTime = new Date(buffAppliedAt).getTime();
      const twoHoursInMs = 2 * 60 * 60 * 1000;
      
      if (now - buffTime > twoHoursInMs) {
        // Buff expired, reset to 1
        if (user) {
          updateDoc(doc(db, 'users', user.uid), {
            questBuffMultiplier: 1,
          }).catch(() => {
            // Ignore errors
          });
        }
        return 1;
      }
    }
    
    return multiplier;
  }, [userProfile, user]);
  
  const hasQuestBuff = questBuffMultiplier === 1.1;
  const questBuffPercent = hasQuestBuff ? 10 : 0;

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

    // Initialize energy for new users
    initializeEnergy(user.uid);

    // Regenerate energy on mount
    regenerateEnergy(user.uid);

    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, (snap) => {
      const data: any = snap.data() || {};
      setUserProfile(data);
      const lvl = Number(data.level ?? 1);
      const curXp = Number(data.xp ?? 0);
      const next = Number(data.xpToNext ?? Math.max(100, lvl * 300));
      
      setLevel(lvl);
      setXp(curXp);
      setXpToNext(next);
      setWins(Number(data.wins ?? 0));
      setLosses(Number(data.losses ?? 0));

      //keep local energy in sync with HUD/user doc
      setEnergy(Number(data.energy ?? 0));
      setMaxEnergy(Number(data.maxEnergy ?? 25));
    });

    // Regenerate energy every 10 minutes
    const energyInterval = setInterval(() => {
      regenerateEnergy(user.uid);
    }, 10 * 60 * 1000); // 10 minutes

    return () => {
      unsubscribe();
      clearInterval(energyInterval);
    };
  }, [user]);


  // Load equipped inventory and show how much it buffs the player (real-time updates)
  useEffect(() => {
    if (!user) {
      setEquippedItems([]);
      setEquipBonus({ strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 });
      setAllInventoryItems([]);
      return;
    }

    const invRef = collection(db, 'users', user.uid, 'inventory');
    const unsubscribe = onSnapshot(invRef, (snapshot) => {
      try {
        const items: any[] = [];
        const allItems: any[] = [];
        let bonus = { strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 };

        snapshot.forEach((docSnap) => {
          const d: any = docSnap.data() || {};
          const itemData = { id: docSnap.id, ...d };
          allItems.push(itemData);
          
          // Only process equipped items
          if (!d.equipped) return;
          
          // Only include items with quantity > 0
          const quantity = Number(d.quantity ?? 1);
          if (quantity <= 0) return;
          
          items.push(itemData);
          const name = (d.name || '').toLowerCase().trim();

          // Item bonuses - using normalized lowercase matching for all items
          // Equipment items
          if (name === 'swift boots' || name.includes('swift boots')) {
            bonus.agility += 3;
            bonus.stamina += 2;
          } else if (name === 'training gloves' || name.includes('training gloves')) {
            bonus.strength += 4;
          } else if (name === 'quickstrike dagger' || name.includes('quickstrike dagger')) {
            bonus.agility += 4;
            bonus.strength += 1;
          } else if (name === 'endurance band' || name.includes('endurance band')) {
            bonus.endurance += 4;
            bonus.stamina += 2;
          } else if (name === 'hydration pack' || name.includes('hydration pack')) {
            bonus.hp += 15;
            bonus.endurance += 1;
          } else if (name === 'steel sword' || name.includes('steel sword')) {
            bonus.strength += 5;
          } 
          // Special items
          else if (name === 'streak emblem' || name.includes('streak emblem')) {
            bonus.strength += 1;
            bonus.stamina += 1;
            bonus.endurance += 1;
            bonus.agility += 1;
          } else if (name === 'resolution relic' || name.includes('resolution relic')) {
            bonus.strength += 3;
            bonus.stamina += 3;
            bonus.endurance += 3;
            bonus.agility += 3;
            bonus.hp += 25;
          } else if (name === 'battle charm' || name.includes('battle charm')) {
            bonus.strength += 2;
            bonus.agility += 2;
          } else if (name === 'power amulet' || name.includes('power amulet')) {
            bonus.strength += 2;
            bonus.stamina += 2;
          }
        });

        setEquippedItems(items);
        setEquipBonus(bonus);
        setAllInventoryItems(allItems);
      } catch (error) {
        console.warn('Failed to load equipped items:', error);
        setEquippedItems([]);
        setEquipBonus({ strength: 0, stamina: 0, endurance: 0, agility: 0, hp: 0 });
        setAllInventoryItems([]);
      }
    });

    return () => unsubscribe();
  }, [user]);

  // Update battle stats when equipped items change during an active battle
  useEffect(() => {
    if (!user || !currentBattle || currentBattle.status !== 'active' || !userProfile) return;
    
    const updateBattleStats = async () => {
      try {
        const currentBonus = await getEquippedBattleBonuses(user.uid);
        const baseMyStats = deriveBattleStats(userProfile);
        const currentStats = currentBattle.players[user.uid];
        
        // Calculate new max HP with equipment bonus
        const newMaxHp = baseMyStats.maxHp + currentBonus.hp;
        const oldMaxHp = currentStats?.maxHp ?? baseMyStats.maxHp;
        const hpDifference = newMaxHp - oldMaxHp;
        
        // Calculate new current HP: add the HP difference to current HP, capped at new max
        const currentHp = currentStats?.hp ?? oldMaxHp;
        const newHp = Math.min(newMaxHp, currentHp + hpDifference);
        
        // Recalculate stats with current equipment
        const updatedMyStats = {
          ...baseMyStats,
          strength: baseMyStats.strength + currentBonus.strength,
          stamina: baseMyStats.stamina + currentBonus.stamina,
          endurance: baseMyStats.endurance + currentBonus.endurance,
          agility: baseMyStats.agility + currentBonus.agility,
          maxHp: newMaxHp,
          hp: newHp,
        };
        
        // Only update if stats actually changed
        if (
          currentStats &&
          (currentStats.strength !== updatedMyStats.strength ||
           currentStats.stamina !== updatedMyStats.stamina ||
           currentStats.endurance !== updatedMyStats.endurance ||
           currentStats.agility !== updatedMyStats.agility ||
           currentStats.maxHp !== updatedMyStats.maxHp ||
           currentStats.hp !== updatedMyStats.hp)
        ) {
          const battleRef = doc(db, 'battles', currentBattle.id);
          await updateDoc(battleRef, {
            [`players.${user.uid}`]: {
              ...currentBattle.players[user.uid],
              ...updatedMyStats,
            },
          });
        }
      } catch (error) {
        console.warn('Failed to update battle stats with equipment:', error);
      }
    };
    
    updateBattleStats();
  }, [equipBonus, currentBattle?.id, userProfile, user?.uid]);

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

    // Base attributes (fixed, not scaling with level)
    const base = 5;
    // Add user's base stat upgrades (only way stats increase)
    let strength = base + Number(profile?.baseStrength ?? 0);
    let stamina = base + Number(profile?.baseStamina ?? 0);
    let endurance = base + Number(profile?.baseEndurance ?? 0);
    let agility = base + Number(profile?.baseAgility ?? 0);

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

    // Daily quest buff (from QuestModal / quests system) - 10% increase, lasts 2 hours
    let questBuff = typeof profile?.questBuffMultiplier === 'number' ? profile.questBuffMultiplier : 1;
    
    // Check if buff has expired (2 hours = 7200000 ms)
    if (questBuff === 1.1 && profile?.questBuffAppliedAt) {
      const now = Date.now();
      const buffTime = new Date(profile.questBuffAppliedAt).getTime();
      const twoHoursInMs = 2 * 60 * 60 * 1000;
      
      if (now - buffTime > twoHoursInMs) {
        // Buff expired, reset to 1
        questBuff = 1;
      }
    }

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

    // Check if user has any items in inventory and remind them to equip
    const hasItems = allInventoryItems.length > 0;
    const hasEquippedItems = equippedItems.length > 0;
    
    if (hasItems && !hasEquippedItems) {
      Alert.alert(
        'Equip Items Before Battle! ⚔️',
        `You have ${allInventoryItems.length} item${allInventoryItems.length > 1 ? 's' : ''} in your inventory. Equipping items will boost your battle stats!\n\nWould you like to go to your inventory to equip items?`,
        [
          { text: 'Start Battle Anyway', onPress: () => proceedWithBattle(opponent) },
          {
            text: 'Go to Inventory',
            onPress: () => {
              (navigation as any).navigate('Inventory');
            },
            style: 'default',
          },
        ],
      );
      return;
    }

    proceedWithBattle(opponent);
  };

  const proceedWithBattle = async (opponent: any) => {
    if (!user || !userProfile) return;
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

  // Check if user has a weapon equipped (sword or dagger)
  const hasWeapon = () => {
    return equippedItems.some((item) => {
      const name = (item.name || '').toLowerCase();
      return name.includes('sword') || name.includes('dagger');
    });
  };

  // Remove consumable item from inventory when used in battle
  const removeConsumableItem = async (itemId: string, quantity: number) => {
    if (!user) return;
    try {
      const itemRef = doc(db, 'users', user.uid, 'inventory', itemId);
      if (quantity > 1) {
        // Decrement quantity if more than 1
        await updateDoc(itemRef, {
          quantity: quantity - 1,
        });
      } else {
        // Remove item completely if quantity is 1
        await deleteDoc(itemRef);
      }
    } catch (error) {
      console.warn('Failed to remove consumable item:', error);
    }
  };

  // Consume equipped item quantity when used in battle
  const consumeEquippedItem = async (itemId: string, currentQuantity: number) => {
    if (!user) return;
    try {
      const itemRef = doc(db, 'users', user.uid, 'inventory', itemId);
      if (currentQuantity > 1) {
        // Decrement quantity
        await updateDoc(itemRef, {
          quantity: currentQuantity - 1,
        });
      } else {
        // Remove item if quantity reaches 0, but unequip it first
        await updateDoc(itemRef, {
          quantity: 0,
          equipped: false,
        });
        // Optionally delete the item completely
        // await deleteDoc(itemRef);
      }
    } catch (error) {
      console.warn('Failed to consume equipped item:', error);
    }
  };

  // Perform a turn: attack or defend
  const performTurn = async (action: 'attack' | 'defend') => {
    if (!user || !currentBattle || !isMyTurn) return;
    
    // Recalculate stats with current equipped items to ensure gear bonuses are applied
    let me, opp, oppUid;
    if (currentBattle.status === 'active') {
      // Get current equipped bonuses
      const currentBonus = await getEquippedBattleBonuses(user.uid);
      const baseMyStats = deriveBattleStats(userProfile);
      const currentStats = currentBattle.players[user.uid];
      
      // Calculate new max HP with equipment bonus
      const newMaxHp = baseMyStats.maxHp + currentBonus.hp;
      const oldMaxHp = currentStats?.maxHp ?? baseMyStats.maxHp;
      const hpDifference = newMaxHp - oldMaxHp;
      
      // Calculate new current HP: add the HP difference to current HP, capped at new max
      const currentHp = currentStats?.hp ?? oldMaxHp;
      const newHp = Math.min(newMaxHp, currentHp + hpDifference);
      
      // Recalculate my stats with current equipment
      const updatedMyStats = {
        ...baseMyStats,
        strength: baseMyStats.strength + currentBonus.strength,
        stamina: baseMyStats.stamina + currentBonus.stamina,
        endurance: baseMyStats.endurance + currentBonus.endurance,
        agility: baseMyStats.agility + currentBonus.agility,
        maxHp: newMaxHp,
        hp: newHp,
      };
      
      // Update battle document with recalculated stats
      const battleRef = doc(db, 'battles', currentBattle.id);
      await updateDoc(battleRef, {
        [`players.${user.uid}`]: {
          ...currentBattle.players[user.uid],
          ...updatedMyStats,
        },
      });
      
      // Refresh battle data
      const updatedBattle = { ...currentBattle };
      updatedBattle.players[user.uid] = {
        ...updatedBattle.players[user.uid],
        ...updatedMyStats,
      };
      setCurrentBattle(updatedBattle);
      
      // Get updated stats
      me = updatedMyStats;
      oppUid = currentBattle.attackerUid === user.uid 
        ? currentBattle.defenderUid 
        : currentBattle.attackerUid;
      opp = updatedBattle.players[oppUid];
    } else {
      const result = getMyAndOpponent();
      me = result.me;
      opp = result.opp;
      oppUid = result.oppUid;
    }
    
    if (!me || !opp || !oppUid) return;

    // Determine energy cost based on action and weapon
    let energyCost = 0;
    if (action === 'attack') {
      energyCost = hasWeapon() ? 5 : 3;
    } else {
      energyCost = 0; // defend - free action
    }

    // Consume energy before performing action (only if cost > 0)
    if (energyCost > 0) {
      const hasEnoughEnergy = await consumeEnergy(user.uid, energyCost);
      if (!hasEnoughEnergy) {
        Alert.alert(
          'Not Enough Energy',
          `You need ${energyCost} energy to attack. Your energy will regenerate over time.`
        );
        return;
      }
    }

    // Consume equipped items when used in battle
    // All equipped items (equipment and consumables) consume 1 quantity per battle action
    for (const item of equippedItems) {
      if (item.quantity && item.quantity > 0) {
        await consumeEquippedItem(item.id, item.quantity);
      }
    }

    const battleRef = doc(db, 'battles', currentBattle.id);

    if (action === 'attack') {
      // NEW DAMAGE SYSTEM:
      // Strength: Increases damage per hit
      // Stamina: Determines number of hits per attack (1 hit per 10 stamina, minimum 1)
      // Endurance & Agility: Reduce incoming damage (applied on defense)
      
      const baseDamagePerHit = 5 + me.strength;
      const numberOfHits = Math.max(1, Math.floor(me.stamina / 10));
      
      // Calculate damage reduction from opponent's endurance and agility
      const enduranceReduction = Math.floor(opp.endurance * 0.3); // 0.3 damage reduction per endurance point
      const agilityReduction = Math.floor(opp.agility * 0.2); // 0.2 damage reduction per agility point
      const totalReduction = enduranceReduction + agilityReduction;
      
      // Calculate total damage across all hits
      let totalDamage = 0;
      const hitDamages: number[] = [];
      
      for (let i = 0; i < numberOfHits; i++) {
        // Small random variance per hit (0.85 to 1.15 multiplier)
        const variance = 0.85 + Math.random() * 0.3;
        let hitDamage = Math.round(baseDamagePerHit * variance);
        
        // Apply damage reduction
        hitDamage = Math.max(1, hitDamage - totalReduction);
        
        hitDamages.push(hitDamage);
        totalDamage += hitDamage;
      }

      const newHp = Math.max(0, opp.hp - totalDamage);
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
          damage: totalDamage,
          numberOfHits: numberOfHits,
          hitDamages: hitDamages,
          createdAt: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      });

      if (newHp <= 0) {
        // Winner reward: XP + a rare item
        try {
          const userRef = doc(db, 'users', user.uid);
          
          // Handle XP gain and level ups with upgrade points
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(userRef);
            if (!snap.exists()) throw new Error('User not found');
            
            const data: any = snap.data() || {};
            let level = Number(data.level ?? 1);
            const previousLevel = level;
            let xp = Number(data.xp ?? 0) + 400;
            let xpToNext = Number(data.xpToNext ?? Math.max(100, level * 300));
            
            // Helper function for XP needed (same as MissionsScreen)
            const xpNeededForLevel = (lvl: number) => Math.max(100, lvl * 300);
            
            // Handles level ups
            let levelsGained = 0;
            while (xp >= xpToNext) {
              xp -= xpToNext;
              level += 1;
              levelsGained += 1;
              xpToNext = xpNeededForLevel(level);
            }
            
            // Award 1 upgrade point per level gained + 1 for winning the battle
            const currentUpgradePoints = Number(data.statUpgradePoints ?? 0);
            const newUpgradePoints = currentUpgradePoints + levelsGained + 1; // +1 for battle win
            
            const currentWins = Number(data.battleWins ?? 0);
            
            tx.update(userRef, {
              xp,
              level,
              xpToNext,
              battleWins: currentWins + 1,
              statUpgradePoints: newUpgradePoints,
            });
            
            // Notify if leveled up
            if (level > previousLevel) {
              setTimeout(() => {
                sendNotification(
                  'Level Up! 🚀',
                  `Congratulations! You reached level ${level}! You earned ${levelsGained + 1} upgrade point${levelsGained + 1 > 1 ? 's' : ''} (${levelsGained} from leveling + 1 from battle win)!`
                );
              }, 100);
            } else {
              // Notify about battle win upgrade point even if no level up
              setTimeout(() => {
                sendNotification(
                  'Battle Won! ⚔️',
                  `You won the battle! You earned 1 upgrade point!`
                );
              }, 100);
            }
          });
          
          // Update weekly-battle-arena mission progress
          try {
            const today = new Date();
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
            const weekKey = getWeekKey(today);
            const battleArenaRef = doc(db, 'users', user.uid, 'missions', 'weekly-battle-arena');
            const battleArenaSnap = await getDoc(battleArenaRef);
            if (battleArenaSnap.exists()) {
              const battleData: any = battleArenaSnap.data();
              const periodKey = battleData.periodKey || weekKey;
              if (periodKey === weekKey) {
                const currentProgress = Number(battleData.progress ?? 0);
                const target = Number(battleData.target ?? 3);
                await updateDoc(battleArenaRef, {
                  progress: Math.min(target, currentProgress + 1),
                  completed: Math.min(target, currentProgress + 1) >= target,
                });
              }
            }
          } catch (missionError) {
            console.warn('Failed to update battle arena mission:', missionError);
          }

          // Check if Battle Charm already exists and stack it
          const invRef = collection(db, 'users', user.uid, 'inventory');
          const existingCharm = await getDocs(
            query(
              invRef,
              where('name', '==', 'Battle Charm'),
              where('category', '==', 'special'),
              where('rarity', '==', 'rare'),
              where('equipped', '==', false)
            )
          );

          if (!existingCharm.empty) {
            // Stack existing charm
            const existingDoc = existingCharm.docs[0];
            const currentQuantity = Number(existingDoc.data().quantity ?? 1);
            await updateDoc(doc(db, 'users', user.uid, 'inventory', existingDoc.id), {
              quantity: currentQuantity + 1,
            });
          } else {
            // Create new charm
            await addDoc(invRef, {
              name: 'Battle Charm',
              category: 'special',
              rarity: 'rare',
              quantity: 1,
              description: 'A rare charm earned from victory in the arena.',
              equipped: false,
              createdAt: serverTimestamp(),
            });
          }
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
              <View>
                <Text style={styles.logText}>
                  {last.actorUid === user?.uid ? 'You' : 'Opponent'} attacked{' '}
                  {last.numberOfHits && last.numberOfHits > 1 ? `(${last.numberOfHits} hits) ` : ''}
                  and dealt {last.damage} damage!
                </Text>
                {last.hitDamages && last.hitDamages.length > 1 && (
                  <Text style={styles.logText}>
                    Hits: {last.hitDamages.join(', ')}
                  </Text>
                )}
              </View>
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
          Progress to next level ({xp} / {xpToNext})
        </Text>
        <View style={{ backgroundColor: '#19327f', height: 10, borderRadius: 6 }}>
          <View
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: 10,
              backgroundColor: '#1b45d7',
              borderRadius: 6,
            }}
          />
        </View>
      </View>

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
            {equippedItems.map((item) => (
              <View key={item.id} style={styles.gearItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gearItemName}>{item.name}</Text>
                  {item.quantity > 1 && (
                    <Text style={styles.gearItemQuantity}>Quantity: {item.quantity}</Text>
                  )}
                </View>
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
  statItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#ffffff', marginBottom: 4, textAlign: 'center' },
  statLabel: { fontSize: 12, color: '#b0c4ff', textAlign: 'center' },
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
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 16,
  },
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
  gearItemQuantity: {
    fontSize: 12,
    color: '#1b45d7',
    fontWeight: '600',
    marginTop: 2,
  },
  gearItemRarity: {
    fontSize: 11,
    color: '#f5a623',
    fontWeight: '600',
  },
});
