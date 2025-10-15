import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';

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
}

export default function MissionsScreen({ navigation }: MissionsScreenProps) {
  const [selectedType, setSelectedType] = useState('all');

  const types = ['all', 'daily', 'weekly', 'monthly', 'special'];

  const missions: Mission[] = [
    {
      id: '1',
      title: 'Daily Steps Goal',
      description: 'Walk 10,000 steps today',
      type: 'daily',
      progress: 8432,
      target: 10000,
      reward: '50 XP + Energy Boost',
      completed: false,
    },
    {
      id: '2',
      title: 'Morning Workout',
      description: 'Complete a 30-minute morning workout',
      type: 'daily',
      progress: 1,
      target: 1,
      reward: '100 XP + Protein Shake',
      completed: true,
    },
    {
      id: '3',
      title: 'Weekly Cardio Challenge',
      description: 'Complete 5 cardio sessions this week',
      type: 'weekly',
      progress: 3,
      target: 5,
      reward: '500 XP + Cardio Badge',
      completed: false,
      deadline: '3 days left',
    },
    {
      id: '4',
      title: 'Hydration Master',
      description: 'Drink 8 glasses of water today',
      type: 'daily',
      progress: 5,
      target: 8,
      reward: '75 XP + Hydration Boost',
      completed: false,
    },
    {
      id: '5',
      title: 'Monthly Fitness Streak',
      description: 'Work out for 20 days this month',
      type: 'monthly',
      progress: 12,
      target: 20,
      reward: '2000 XP + Streak Master Badge',
      completed: false,
      deadline: '18 days left',
    },
    {
      id: '6',
      title: 'New Year Resolution',
      description: 'Complete 100 workouts this year',
      type: 'special',
      progress: 23,
      target: 100,
      reward: '10000 XP + Resolution Badge',
      completed: false,
    },
  ];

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

  const filteredMissions = missions.filter(mission => 
    selectedType === 'all' || mission.type === selectedType
  );

  const claimReward = (mission: Mission) => {
    Alert.alert(
      'Claim Reward',
      `Congratulations! You've completed "${mission.title}"!\n\nReward: ${mission.reward}`,
      [
        { text: 'Claim', onPress: () => {
          // Handle reward claiming logic
          Alert.alert('Success', 'Reward claimed successfully!');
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
          <Text style={styles.progressValue}>2/4</Text>
          <Text style={styles.progressLabel}>Daily Missions</Text>
        </View>
        <View style={styles.progressItem}>
          <Text style={styles.progressValue}>1/2</Text>
          <Text style={styles.progressLabel}>Weekly Missions</Text>
        </View>
        <View style={styles.progressItem}>
          <Text style={styles.progressValue}>12/20</Text>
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
              {mission.deadline && (
                <Text style={styles.deadlineText}>{mission.deadline}</Text>
              )}
            </View>

            {/* Action Button */}
            {mission.completed ? (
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
