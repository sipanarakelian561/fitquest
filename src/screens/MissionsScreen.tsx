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
  getDoc,
  addDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import { getTodayHealthSummary, requestHealthPermissions } from '../services/Health';
import { sendNotification } from '../services/Notifications';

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
  return Math.max(100, level * 300);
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
      reward: '50 XP + Swift Boots (common gear)',
      completed: false,
    },
    {
      id: 'daily-morning-workout',
      title: 'Morning Workout',
      description: 'Complete a 30-minute morning workout',
      type: 'daily',
      progress: 0,
      target: 1,
      reward: '100 XP + Training Gloves (common gear)',
      completed: false,
    },
    {
      id: 'weekly-cardio',
      title: 'Weekly Cardio Challenge',
      description: 'Complete 5 cardio sessions this week',
      type: 'weekly',
      progress: 0,
      target: 5,
      reward: '500 XP + Endurance Band (rare gear)',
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
      reward: '75 XP + Hydration Pack (common gear)',
      completed: false,
    },
    {
      id: 'monthly-streak',
      title: 'Monthly Fitness Streak',
      description: 'Work out for 20 days this month',
      type: 'monthly',
      progress: 0,
      target: 20,
      reward: '2000 XP + Streak Emblem (ultra rare gear)',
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
      reward: '10000 XP + Resolution Relic (ultra rare gear)',
      completed: false,
    },
    {
      id: 'weekly-battle-arena',
      title: 'Battle Arena Champion',
      description: 'Win 3 battles this week',
      type: 'weekly',
      progress: 0,
      target: 3,
      reward: '750 XP + Battle Charm (rare gear)',
      completed: false,
      deadline: '3 days left',
    },
    {
      id: 'daily-agility-drill',
      title: 'Agility Drill',
      description: 'Complete 50 jumping jacks today',
      type: 'daily',
      progress: 0,
      target: 50,
      reward: '150 XP + Quickstrike Dagger (rare gear)',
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

  // 🔹 Sync HealthKit steps into the "daily-steps" mission progress
  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const syncDailyStepsMission = async () => {
      if (cancelled) return;

      const summary = await getTodayHealthSummary();
      if (cancelled) return;

      const steps = Math.max(0, Math.round(summary.steps));
      if (!user || steps <= 0) return;

      const missionRef = doc(db, 'users', user.uid, 'missions', 'daily-steps');
      const snap = await getDoc(missionRef);
      if (!snap.exists()) return;

      const data: any = snap.data();
      const currentKey = getPeriodKey(data.type || 'daily');

      // If the stored period doesn't match today, let the main listener reset it
      if (data.periodKey && data.periodKey !== currentKey) {
        return;
      }

      const currentProgress = Number(data.progress ?? 0);
      const target = Number(data.target ?? 10000);
      const nextProgress = Math.max(currentProgress, steps);

      if (nextProgress !== currentProgress) {
        await updateDoc(missionRef, {
          progress: nextProgress,
          completed: nextProgress >= target,
        });
      }
    };

    (async () => {
      const granted = await requestHealthPermissions();
      if (!granted) return;
      await syncDailyStepsMission();
      // Refresh roughly every 30 seconds while this screen is mounted
      interval = setInterval(syncDailyStepsMission, 30 * 1000);
    })();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setMissions([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'missions');
    const unsubscribe = onSnapshot(
      ref,
      async (snapshot) => {
        const existingMissionIds = new Set<string>();
        const list: Mission[] = [];
        const updates: Promise<any>[] = [];
        const syncUpdates: Promise<any>[] = [];

        // First pass: process existing missions and check for period resets
        snapshot.forEach((d) => {
        existingMissionIds.add(d.id);
        const data: any = d.data();
        const currentKey = getPeriodKey(data.type);
        
        // Check if period has changed (reset progress)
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
        
        const progress = Number(data.progress ?? 0);
        const target = Number(data.target ?? 1);
        const wasCompleted = Boolean(data.completed);
        const isNowCompleted = progress >= target;
        
        // Check if mission just completed
        if (isNowCompleted && !wasCompleted && d.id) {
          sendNotification(
            'Mission Completed! 🎉',
            `You completed "${data.title}"! Claim your reward: ${data.reward}`
          );
        }
        
        list.push({
          id: d.id,
          title: data.title,
          description: data.description,
          type: data.type,
          progress,
          target,
          reward: data.reward,
          completed: isNowCompleted,
          deadline: data.deadline ?? undefined,
          claimed: Boolean(data.claimed),
        });
      });

      // Second pass: sync templates with Firebase
      // Create missing missions and update existing ones to match templates
      for (const template of missionTemplates) {
        const existingMission = list.find(m => m.id === template.id);
        const currentKey = getPeriodKey(template.type);
        
        if (!existingMission) {
          // Mission doesn't exist, create it
          syncUpdates.push(
            setDoc(
              doc(db, 'users', user.uid, 'missions', template.id),
              {
                ...template,
                periodKey: currentKey,
                claimed: false,
              },
              { merge: true }
            )
          );
        } else {
          // Mission exists, update it to match template (preserve progress and claimed status)
          const existingData = snapshot.docs.find(d => d.id === template.id)?.data();
          const currentProgress = Number(existingData?.progress ?? 0);
          const currentClaimed = Boolean(existingData?.claimed ?? false);
          const existingPeriodKey = existingData?.periodKey;
          
          // Only update if template fields have changed (title, description, target, reward, deadline)
          const needsUpdate = 
            existingData?.title !== template.title ||
            existingData?.description !== template.description ||
            existingData?.target !== template.target ||
            existingData?.reward !== template.reward ||
            existingData?.deadline !== template.deadline ||
            existingData?.type !== template.type ||
            (existingPeriodKey && existingPeriodKey !== currentKey);
          
          if (needsUpdate) {
            syncUpdates.push(
              setDoc(
                doc(db, 'users', user.uid, 'missions', template.id),
                {
                  id: template.id,
                  title: template.title,
                  description: template.description,
                  type: template.type,
                  target: template.target,
                  reward: template.reward,
                  deadline: template.deadline,
                  periodKey: existingPeriodKey || currentKey,
                  progress: currentProgress,
                  completed: currentProgress >= template.target,
                  claimed: currentClaimed,
                },
                { merge: true }
              )
            );
          }
        }
      }

      // Execute all updates
      if (updates.length > 0) await Promise.all(updates);
      if (syncUpdates.length > 0) await Promise.all(syncUpdates);
      
      // If we created/updated missions, the listener will fire again with updated data
      // For now, set the missions we have
      setMissions(list);
    },
    (error) => {
      console.error('[Missions] Error in snapshot listener:', error);
      // If permission denied, try to initialize missions anyway
      if (error.code === 'permission-denied') {
        console.warn('[Missions] Permission denied, attempting to initialize missions...');
        // Try to create missions directly
        (async () => {
          try {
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
          } catch (initError) {
            console.error('[Missions] Failed to initialize missions:', initError);
          }
        })();
      }
    }
    );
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

  // Item database with known items and their properties
  const itemDatabase: Record<string, { category: string; rarity: string; description: string }> = {
    'swift boots': {
      category: 'equipment',
      rarity: 'common',
      description: 'Lightweight boots that slightly increase your agility and stamina.',
    },
    'training gloves': {
      category: 'equipment',
      rarity: 'common',
      description: 'Gloves that slightly boost your strength for melee attacks.',
    },
    'hydration pack': {
      category: 'equipment',
      rarity: 'common',
      description: 'A pack that helps you recover a bit more HP when defending.',
    },
    'endurance band': {
      category: 'equipment',
      rarity: 'rare',
      description: 'A band that meaningfully enhances your endurance and stamina.',
    },
    'streak emblem': {
      category: 'special',
      rarity: 'legendary',
      description: 'An ultra-rare emblem that boosts all battle stats slightly.',
    },
    'resolution relic': {
      category: 'special',
      rarity: 'legendary',
      description: 'An ultra-rare relic granting a powerful bonus in battles.',
    },
    'quickstrike dagger': {
      category: 'equipment',
      rarity: 'rare',
      description: 'A swift dagger that significantly increases your agility in battle.',
    },
    'battle charm': {
      category: 'special',
      rarity: 'rare',
      description: 'A rare charm earned from victory in the arena.',
    },
  };

  // Parse item name and rarity from reward string
  const parseItemFromReward = (reward: string): { name: string; category: string; rarity: string; description: string } | null => {
    if (!reward) return null;
    
    // Remove XP part to focus on item
    let itemPart = reward;
    const xpMatch = reward.match(/(\d+)\s*XP/i);
    if (xpMatch) {
      itemPart = reward.substring(reward.indexOf(xpMatch[0]) + xpMatch[0].length).trim();
    }
    
    // Try multiple patterns to extract item name
    let itemName = '';
    let rarityHint = '';
    
    // Pattern 1: " + Item Name (rarity gear)"
    const pattern1 = itemPart.match(/\+\s*([^(]+?)(?:\s*\(([^)]+)\))?/i);
    if (pattern1) {
      itemName = pattern1[1].trim();
      rarityHint = pattern1[2]?.toLowerCase().trim() || '';
    } else {
      // Pattern 2: Just look for item name after "+" or "and"
      const pattern2 = itemPart.match(/(?:\+|\band\b)\s*([^(]+?)(?:\s*\(([^)]+)\))?/i);
      if (pattern2) {
        itemName = pattern2[1].trim();
        rarityHint = pattern2[2]?.toLowerCase().trim() || '';
      } else {
        // Pattern 3: Look for known item names directly in the string
        const rewardLower = reward.toLowerCase();
        for (const [key, value] of Object.entries(itemDatabase)) {
          if (rewardLower.includes(key)) {
            // Find the actual item name with proper capitalization
            const nameMatch = reward.match(new RegExp(`(${key.replace(/\s+/g, '\\s+')})`, 'i'));
            if (nameMatch) {
              itemName = nameMatch[1];
              // Try to extract rarity hint
              const rarityMatch = reward.match(/\(([^)]+)\)/i);
              if (rarityMatch) {
                rarityHint = rarityMatch[1].toLowerCase();
              }
              break;
            }
          }
        }
      }
    }
    
    if (!itemName) {
      return null;
    }
    
    // Normalize item name (capitalize first letter of each word)
    const normalizedName = itemName.split(' ').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    ).join(' ');
    
    // Check if we know this item in the database
    const itemKey = itemName.toLowerCase();
    if (itemDatabase[itemKey]) {
      return {
        name: normalizedName,
        ...itemDatabase[itemKey],
      };
    }
    
    // Determine rarity from hint or item name
    let rarity = 'common';
    if (rarityHint) {
      if (rarityHint.includes('ultra rare') || rarityHint.includes('legendary')) {
        rarity = 'legendary';
      } else if (rarityHint.includes('rare') || rarityHint.includes('epic')) {
        rarity = rarityHint.includes('epic') ? 'epic' : 'rare';
      }
    } else {
      // Try to infer from item name if it contains rarity keywords
      const nameLower = itemName.toLowerCase();
      if (nameLower.includes('legendary') || nameLower.includes('ultra')) {
        rarity = 'legendary';
      } else if (nameLower.includes('rare') || nameLower.includes('epic')) {
        rarity = nameLower.includes('epic') ? 'epic' : 'rare';
      }
    }
    
    // Determine category based on item name
    let category = 'equipment';
    const nameLower = itemName.toLowerCase();
    if (nameLower.includes('emblem') || nameLower.includes('relic') || nameLower.includes('charm')) {
      category = 'special';
    } else if (nameLower.includes('potion') || nameLower.includes('elixir') || nameLower.includes('pack') && nameLower.includes('hydration')) {
      category = 'consumables';
    } else if (nameLower.includes('dagger') || nameLower.includes('sword') || nameLower.includes('boots') || nameLower.includes('gloves') || nameLower.includes('band')) {
      category = 'equipment';
    }
    
    // Ensure proper capitalization for the final name
    const finalName = normalizedName || itemName.split(' ').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    ).join(' ');
    
    return {
      name: finalName,
      category,
      rarity,
      description: `A ${rarity} ${category} item earned from completing missions.`,
    };
  };

  // Map each mission to a battle item that buffs the character.
  // Daily missions -> common, weekly -> rare, monthly/special -> ultra-rare (legendary).
  const getBattleItemForMission = (mission: Mission) => {
    // Check mission ID and title for specific items (like agility drill)
    const missionId = (mission.id || '').toLowerCase();
    const missionTitle = (mission.title || '').toLowerCase();
    
    // Check for agility drill
    if ((missionId.includes('agility') && missionId.includes('drill')) ||
        (missionTitle.includes('agility') && missionTitle.includes('drill'))) {
      return {
        name: 'Quickstrike Dagger',
        category: 'equipment',
        rarity: 'rare',
        description: 'A swift dagger that significantly increases your agility in battle.',
      };
    }
    
    // Check for battle arena victory (battle charm)
    if ((missionId.includes('battle') && missionId.includes('arena')) ||
        (missionTitle.includes('battle') && missionTitle.includes('arena'))) {
      return {
        name: 'Battle Charm',
        category: 'special',
        rarity: 'rare',
        description: 'A rare charm earned from victory in the arena.',
      };
    }
    
    // Mission ID mapping first (most reliable)
    // This ensures specific missions always get the correct item
    switch (mission.id) {
      case 'daily-steps':
        console.log('[Missions] Returning Swift Boots for daily-steps mission');
        return {
          name: 'Swift Boots',
          category: 'equipment',
          rarity: 'common',
          description: 'Lightweight boots that slightly increase your agility and stamina.',
        };
      case 'daily-morning-workout':
        console.log('[Missions] Returning Training Gloves for daily-morning-workout mission');
        return {
          name: 'Training Gloves',
          category: 'equipment',
          rarity: 'common',
          description: 'Gloves that slightly boost your strength for melee attacks.',
        };
      case 'daily-hydration':
        console.log('[Missions] Returning Hydration Pack for daily-hydration mission');
        return {
          name: 'Hydration Pack',
          category: 'equipment',
          rarity: 'common',
          description: 'A pack that helps you recover a bit more HP when defending.',
        };
      case 'weekly-cardio':
        console.log('[Missions] Returning Endurance Band for weekly-cardio mission');
        return {
          name: 'Endurance Band',
          category: 'equipment',
          rarity: 'rare',
          description: 'A band that meaningfully enhances your endurance and stamina.',
        };
      case 'monthly-streak':
        console.log('[Missions] Returning Streak Emblem for monthly-streak mission');
        return {
          name: 'Streak Emblem',
          category: 'special',
          rarity: 'legendary',
          description: 'An ultra-rare emblem that boosts all battle stats slightly.',
        };
      case 'special-new-year':
        console.log('[Missions] Returning Resolution Relic for special-new-year mission');
        return {
          name: 'Resolution Relic',
          category: 'special',
          rarity: 'legendary',
          description: 'An ultra-rare relic granting a powerful bonus in battles.',
        };
      case 'weekly-battle-arena':
        console.log('[Missions] Returning Battle Charm for weekly-battle-arena mission');
        return {
          name: 'Battle Charm',
          category: 'special',
          rarity: 'rare',
          description: 'A rare charm earned from victory in the arena.',
        };
      case 'daily-agility-drill':
        console.log('[Missions] Returning Quickstrike Dagger for daily-agility-drill mission');
        return {
          name: 'Quickstrike Dagger',
          category: 'equipment',
          rarity: 'rare',
          description: 'A swift dagger that significantly increases your agility in battle.',
        };
      default:
        // If no mission ID match, try to parse from reward string
        if (mission.reward) {
          const parsedItem = parseItemFromReward(mission.reward);
          if (parsedItem) {
            console.log('[Missions] Parsed item from reward:', parsedItem);
            return parsedItem;
          } else {
            console.warn('[Missions] Failed to parse item from reward:', mission.reward);
          }
        }
        return null;
    }
  };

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

              // Get item reward from mission (parses from reward string or uses mission ID mapping)
              const battleItem = getBattleItemForMission(mission);
              console.log('[Missions] getBattleItemForMission returned:', battleItem, 'for mission:', mission.id);
              
              if (gained > 0) {
                const userRef = doc(db, 'users', user.uid);

                //update XP, level, xpToNext, dailyQuestsCompleted
                await runTransaction(db, async (tx) => {
                  const snap = await tx.get(userRef);
                  const data: any = snap.exists() ? snap.data() : {};

                  let level = Number(data.level ?? 1);
                  const previousLevel = level;
                  let xp = Number(data.xp ?? 0) + gained;
                  let xpToNext = Number(
                    data.xpToNext ?? xpNeededForLevel(level)
                  );

                  // Handles level ups
                  let levelsGained = 0;
                  while (xp >= xpToNext) {
                    xp -= xpToNext;
                    level += 1;
                    levelsGained += 1;
                    xpToNext = xpNeededForLevel(level);
                  }

                  // Award 1 upgrade point per level gained
                  const currentUpgradePoints = Number(data.statUpgradePoints ?? 0);
                  const newUpgradePoints = currentUpgradePoints + levelsGained;

                  tx.update(userRef, {
                    xp,
                    level,
                    xpToNext,
                    statUpgradePoints: newUpgradePoints,
                  });
                  
                  // Check if user leveled up and send notification
                  if (level > previousLevel) {
                    // Send notification after transaction completes
                    setTimeout(() => {
                      sendNotification(
                        'Level Up! 🚀',
                        `Congratulations! You reached level ${level}! You earned ${levelsGained} upgrade point${levelsGained > 1 ? 's' : ''}!`
                      );
                    }, 100);
                  }
                });
              }

              // Add item to inventory if mission rewards an item
              // Check if item already exists (same name, category, rarity, not equipped) and stack it
              if (battleItem) {
                try {
                  console.log('[Missions] Adding item to inventory:', battleItem);
                  console.log('[Missions] Mission ID:', mission.id, 'Mission reward:', mission.reward);
                  const invRef = collection(db, 'users', user.uid, 'inventory');
                  const existingItems = await getDocs(
                    query(
                      invRef,
                      where('name', '==', battleItem.name),
                      where('category', '==', battleItem.category),
                      where('rarity', '==', battleItem.rarity),
                      where('equipped', '==', false)
                    )
                  );

                  if (!existingItems.empty) {
                    // Item exists, increment quantity
                    const existingDoc = existingItems.docs[0];
                    const currentQuantity = Number(existingDoc.data().quantity ?? 1);
                    console.log('[Missions] Stacking item, new quantity:', currentQuantity + 1);
                    await updateDoc(doc(db, 'users', user.uid, 'inventory', existingDoc.id), {
                      quantity: currentQuantity + 1,
                    });
                    console.log('[Missions] Successfully updated item quantity in inventory');
                  } else {
                    // New item, create it
                    console.log('[Missions] Creating new item in inventory:', battleItem.name);
                    await addDoc(invRef, {
                      name: battleItem.name,
                      category: battleItem.category,
                      rarity: battleItem.rarity,
                      description: battleItem.description,
                      quantity: 1,
                      equipped: false,
                      createdAt: serverTimestamp(),
                    });
                    console.log('[Missions] Successfully created item in inventory:', battleItem.name);
                  }
                } catch (itemError) {
                  console.error('[Missions] Failed to add item to inventory:', itemError, battleItem);
                  Alert.alert('Error', `Failed to add ${battleItem.name} to inventory. Please try again.`);
                }
              } else {
                console.warn('[Missions] No battle item found for mission:', mission.id, mission.reward);
                console.warn('[Missions] Mission details:', JSON.stringify(mission, null, 2));
              }

              const rewardMessage = [];
              if (gained > 0) {
                rewardMessage.push(`${gained} XP added`);
              }
              if (battleItem) {
                rewardMessage.push(`${battleItem.name} added to inventory`);
              }

              Alert.alert(
                'Reward Claimed',
                rewardMessage.length > 0
                  ? rewardMessage.join(' and ') + '.'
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
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
    flex: 1,
    marginRight: 12,
  },
  badge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  description: {
    fontSize: 14,
    color: '#b0c4ff',
    marginBottom: 12,
  },
  progressBar: {
    height: 8,
    backgroundColor: '#0a1543',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#19327f',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: '#b0c4ff',
    marginBottom: 8,
  },
  reward: {
    fontSize: 14,
    color: '#f5a623',
    fontWeight: '600',
    marginBottom: 8,
  },
  deadlineText: {
    fontSize: 12,
    color: '#b0c4ff',
    marginBottom: 12,
    fontStyle: 'italic',
  },
  claimButton: {
    backgroundColor: '#1b45d7',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  claimText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },
  continueButton: {
    backgroundColor: '#1b45d7',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  continueText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },
});
