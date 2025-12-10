// @ts-nocheck
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

export default function TopHUD() {
  const navigation = useNavigation();
  const { user } = useAuth();

  const [level, setLevel] = useState(1);
  const [xp, setXp] = useState(0);
  const [xpToNext, setXpToNext] = useState(1000);
  const [profileImage, setProfileImage] = useState<string | null>(null);

  // quests & energy state
  const [dailyQuestsCompleted, setDailyQuestsCompleted] = useState(0);
  const [dailyQuestsTarget, setDailyQuestsTarget] = useState(3);
  const [energy, setEnergy] = useState(0);
  const [maxEnergy, setMaxEnergy] = useState(25);

  useEffect(() => {
    if (!user) return;

    const ref = doc(db, 'users', user.uid);
    const unsub = onSnapshot(ref, (snap) => {
      const d = snap.data() || {};

      const lvl = Number(d.level) || 1;
      const curXp = Number(d.xp) || 0;
      const next = Number(d.xpToNext) || Math.max(100, lvl * 1000);

      setLevel(lvl);
      setXp(curXp);
      setXpToNext(next);

      setProfileImage(
        typeof d.profileImage === 'string' && d.profileImage.length > 0
          ? d.profileImage
          : null
      );

      //added: read quests + energy
      setDailyQuestsCompleted(Number(d.dailyQuestsCompleted ?? 0));
      setDailyQuestsTarget(Number(d.dailyQuestsTarget ?? 3));

      setEnergy(Number(d.energy ?? 0));
      setMaxEnergy(Number(d.maxEnergy ?? 25));
    });

    return unsub;
  }, [user]);

  const progress = useMemo(() => {
    if (!xpToNext || xpToNext <= 0) return 0;
    const p = Math.max(0, Math.min(1, xp / xpToNext));
    return p;
  }, [xp, xpToNext]);

  return (
    <View style={styles.container}>
      {/* Profile Picture Button */}
      <TouchableOpacity
        style={styles.profileContainer}
        onPress={() => navigation.navigate('Profile')}
      >
        <Image
          source={{ uri: profileImage || 'https://via.placeholder.com/60' }}
          style={styles.profileImage}
        />
      </TouchableOpacity>

      {/* Center Section */}
      <View style={styles.centerSection}>
        <View style={styles.levelRow}>
          <Text style={styles.levelText}>Level {level}</Text>
          <View style={styles.levelBar}>
            <View
              style={[
                styles.levelFill,
                { width: `${Math.round(progress * 100)}%` },
              ]}
            />
          </View>
        </View>
        <Text style={styles.xpText}>
          {xp} / {xpToNext}
        </Text>
      </View>

      {/* Right Icons */}
      <View style={styles.rightIcons}>
        {/* Quests */}
        <View style={styles.iconBox}>
          <Ionicons
            name="alert-circle-outline"
            size={22}
            color={palette.textSecondary}
          />
          <Text style={styles.iconLabel}>
            {dailyQuestsCompleted} / {dailyQuestsTarget}
          </Text>
        </View>

        {/* Energy */}
        <View style={styles.iconBox}>
          <Ionicons
            name="star-outline"
            size={22}
            color={palette.textSecondary}
          />
          <Text style={styles.iconLabel}>
            {energy} / {maxEnergy}
          </Text>
        </View>
      </View>
    </View>
  );
}

const palette = {
  background: '#0a1543', // deep blue background
  surface: '#132a73', // secondary background
  border: '#19327f', // borders/dividers
  primary: '#1b45d7', // bright blue accent
  highlight: '#021fa0', // darker accent for buttons/icons
  textPrimary: '#ffffff', // white text
  textSecondary: '#b0c4ff', // muted text
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.background,
    borderBottomWidth: 1,
    borderColor: palette.border,
    // Extra top padding on iOS so the HUD sits comfortably below the notch / Dynamic Island
    paddingTop: Platform.OS === 'ios' ? 60 : 0,
    height: Platform.OS === 'ios' ? 140 : 80,
    paddingHorizontal: 10,
  },

  // Profile
  profileContainer: {
    width: 60,
    height: 60,
    backgroundColor: palette.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.border,
  },
  profileImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },

  // Centering(level / XP)
  centerSection: {
    flex: 1,
    marginHorizontal: 10,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  levelText: {
    fontWeight: '700',
    fontSize: 14,
    color: palette.textPrimary,
    marginRight: 8,
  },
  levelBar: {
    flex: 1,
    height: 1,
    backgroundColor: palette.primary,
    borderRadius: 999,
    overflow: 'hidden',
  },
  levelFill: { height: 1, backgroundColor: '#4ade80' },
  xpText: {
    fontSize: 12,
    fontWeight: '500',
    color: palette.textSecondary,
    marginTop: 3,
  },

  // Icons
  rightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    alignItems: 'center',
    marginLeft: 15,
  },
  iconLabel: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
 });
