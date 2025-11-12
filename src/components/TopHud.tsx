// @ts-nocheck
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

export default function TopHUD() {
  const navigation = useNavigation();

  return (
    <View style={styles.container}>
      {/* Profile Picture Button */}
      <TouchableOpacity
        style={styles.profileContainer}
        onPress={() => navigation.navigate('Profile')}
      >
        <Image
          source={{ uri: 'https://via.placeholder.com/60' }}
          style={styles.profileImage}
        />
      </TouchableOpacity>

      {/* Center Section */}
      <View style={styles.centerSection}>
        <View style={styles.levelRow}>
          <Text style={styles.levelText}>Level 50</Text>
          <View style={styles.levelLine} />
        </View>
        <Text style={styles.xpText}>0 / 50000</Text>
      </View>

      {/* Right Icons */}
      <View style={styles.rightIcons}>
        <View style={styles.iconBox}>
          <Ionicons name="alert-circle-outline" size={22} color={palette.textSecondary} />
          <Text style={styles.iconLabel}>0 / 3</Text>
        </View>
        <View style={styles.iconBox}>
          <Ionicons name="star-outline" size={22} color={palette.textSecondary} />
          <Text style={styles.iconLabel}>25 / 25</Text>
        </View>
      </View>
    </View>
  );
}

const palette = {
  background: '#0a1543',   // deep blue background
  surface: '#132a73',      // secondary background
  border: '#19327f',       // borders/dividers
  primary: '#1b45d7',      // bright blue accent
  highlight: '#021fa0',    // darker accent for buttons/icons
  textPrimary: '#ffffff',  // white text
  textSecondary: '#b0c4ff',// muted text
};


const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.background,
    borderBottomWidth: 1,
    borderColor: palette.border,
    height: 80,
    paddingHorizontal: 10,
  },

  // PROFILE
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

  // CENTER (level / XP)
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
  levelLine: {
    flex: 1,
    height: 1,
    backgroundColor: palette.primary,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '500',
    color: palette.textSecondary,
    marginTop: 3,
  },

  // ICONS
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
