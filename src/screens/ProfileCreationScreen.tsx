import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

interface ProfileCreationScreenProps {
  navigation: any;
}

export default function ProfileCreationScreen({ navigation }: ProfileCreationScreenProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [fitnessGoal, setFitnessGoal] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [activityLevel, setActivityLevel] = useState<'Sedentary' | 'Light' | 'Active' | 'Very Active' | ''>('');
  const [loading, setLoading] = useState(false);
  const { user, refreshProfileStatus } = useAuth();

  const fitnessGoals = [
    'Weight Loss',
    'Muscle Gain',
    'General Fitness',
    'Endurance Training',
    'Strength Training',
  ];
  const activityLevels = ['Sedentary', 'Light', 'Active', 'Very Active'];

  const calculateTDEE = (g: string, w: number, h: number, a: number, activity: string) => {
    let bmr: number | null = null;
    if (g === 'Male') bmr = 88.36 + 13.4 * w + 4.8 * h - 5.7 * a;
    else if (g === 'Female') bmr = 447.6 + 9.2 * w + 3.1 * h - 4.3 * a;
    else return null;
    const multiplier =
      activity === 'Sedentary' ? 1.2 :
      activity === 'Light' ? 1.375 :
      activity === 'Active' ? 1.55 :
      activity === 'Very Active' ? 1.725 : 1;
    return Math.round(bmr * multiplier);
  };

  const calculateTDEEGoal = (baseTDEE: number | null, goal: string) => {
    if (!baseTDEE) return null;
    switch (goal) {
      case 'Weight Loss': return Math.round(baseTDEE * 0.8);
      case 'Muscle Gain': return Math.round(baseTDEE * 1.15);
      case 'General Fitness': return baseTDEE;
      default: return baseTDEE;
    }
  };

  const handleCreateProfile = async () => {
    if (!firstName || !lastName || !age || !height || !weight || !fitnessGoal || !gender || !activityLevel) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (!user) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    const parsedAge = parseInt(age);
    const parsedHeight = parseFloat(height);
    const parsedWeight = parseFloat(weight);
    const baseTDEE = calculateTDEE(gender, parsedWeight, parsedHeight, parsedAge, activityLevel);
    const tdeeGoal = calculateTDEEGoal(baseTDEE, fitnessGoal);

    setLoading(true);
    try {
      const userProfile = {
        firstName, lastName, gender, activityLevel,
        age: parsedAge, height: parsedHeight, weight: parsedWeight,
        fitnessGoal, tdee: baseTDEE, tdeeGoal,
        createdAt: new Date(), updatedAt: new Date(),
      };
      await setDoc(doc(db, 'users', user.uid), userProfile);
      await refreshProfileStatus();
      Alert.alert(
        'Profile Created',
        `Your estimated calories for ${fitnessGoal} is ${tdeeGoal} kcal/day.`,
        [{ text: 'Continue', onPress: () => {} }]
      );
    } catch (error: any) {
      Alert.alert('Error', 'Failed to create profile: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <Text style={styles.title}>Create Your Profile</Text>
          <Text style={styles.subtitle}>Tell us about yourself to personalize your fitness journey</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>First Name</Text>
              <TextInput
                style={styles.input}
                placeholder="First name"
                placeholderTextColor="#b0c4ff"
                value={firstName}
                onChangeText={setFirstName}
              />
            </View>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Last Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Last name"
                placeholderTextColor="#b0c4ff"
                value={lastName}
                onChangeText={setLastName}
              />
            </View>
          </View>

          {/* Gender */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Gender</Text>
            <View style={styles.goalContainer}>
              {['Male', 'Female', 'Other'].map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.goalButton, gender === g && styles.goalButtonSelected]}
                  onPress={() => setGender(g as any)}>
                  <Text style={[styles.goalButtonText, gender === g && styles.goalButtonTextSelected]}>
                    {g}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Activity */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Workout Frequency</Text>
            <View style={styles.goalContainer}>
              {activityLevels.map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[styles.goalButton, activityLevel === level && styles.goalButtonSelected]}
                  onPress={() => setActivityLevel(level as any)}>
                  <Text style={[styles.goalButtonText, activityLevel === level && styles.goalButtonTextSelected]}>
                    {level}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Age, Height */}
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Age</Text>
              <TextInput
                style={styles.input}
                placeholder="Age"
                placeholderTextColor="#b0c4ff"
                value={age}
                onChangeText={setAge}
                keyboardType="numeric"
              />
            </View>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Height (cm)</Text>
              <TextInput
                style={styles.input}
                placeholder="Height"
                placeholderTextColor="#b0c4ff"
                value={height}
                onChangeText={setHeight}
                keyboardType="numeric"
              />
            </View>
          </View>

          {/* Weight */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Weight (kg)</Text>
            <TextInput
              style={styles.input}
              placeholder="Weight"
              placeholderTextColor="#b0c4ff"
              value={weight}
              onChangeText={setWeight}
              keyboardType="numeric"
            />
          </View>

          {/* Fitness Goal */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Fitness Goal</Text>
            <View style={styles.goalContainer}>
              {fitnessGoals.map((goal) => (
                <TouchableOpacity
                  key={goal}
                  style={[styles.goalButton, fitnessGoal === goal && styles.goalButtonSelected]}
                  onPress={() => setFitnessGoal(goal)}>
                  <Text style={[styles.goalButtonText, fitnessGoal === goal && styles.goalButtonTextSelected]}>
                    {goal}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Buttons */}
          <TouchableOpacity style={[styles.button, styles.primaryButton]} onPress={handleCreateProfile} disabled={loading}>
            <Text style={styles.buttonText}>
              {loading ? 'Creating Profile...' : 'Create Profile'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.button, styles.skipButton]} onPress={() => {}}>
            <Text style={styles.skipButtonText}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a1543' },
  scrollContainer: { flexGrow: 1, padding: 20, paddingTop: 40 },
  header: { alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#ffffff', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#b0c4ff', textAlign: 'center' },
  form: { width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  inputContainer: { marginBottom: 20 },
  halfWidth: { width: '48%' },
  label: { fontSize: 16, fontWeight: '600', color: '#b0c4ff', marginBottom: 8 },
  input: {
    backgroundColor: '#132a73',
    borderWidth: 1,
    borderColor: '#19327f',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#ffffff',
  },
  goalContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalButton: {
    backgroundColor: '#132a73',
    borderWidth: 1,
    borderColor: '#19327f',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
  },
  goalButtonSelected: { backgroundColor: '#1b45d7', borderColor: '#1b45d7' },
  goalButtonText: { color: '#b0c4ff', fontSize: 14, fontWeight: '500' },
  goalButtonTextSelected: { color: '#ffffff' },
  button: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 16 },
  primaryButton: { backgroundColor: '#1b45d7' },
  skipButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#19327f' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  skipButtonText: { color: '#b0c4ff', fontSize: 16, fontWeight: '600' },
});
