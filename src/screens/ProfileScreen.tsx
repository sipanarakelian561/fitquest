import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import {launchCamera, launchImageLibrary, CameraOptions, ImageLibraryOptions} from 'react-native-image-picker';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import SettingsModal from '../components/SettingsModal';

interface ProfileScreenProps {
  navigation: any;
}

export default function ProfileScreen({ navigation }: ProfileScreenProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [fitnessGoal, setFitnessGoal] = useState('');
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Settings modal state
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [volume, setVolume] = useState(50);

  const { user, refreshProfileStatus, logout } = useAuth();

  const fitnessGoals = [
    'Weight Loss',
    'Muscle Gain',
    'General Fitness',
    'Endurance Training',
    'Strength Training',
  ];

  useEffect(() => {
    loadUserProfile();
  }, [user]);

  const loadUserProfile = async () => {
    if (!user) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setFirstName(userData.firstName || '');
        setLastName(userData.lastName || '');
        setAge(userData.age?.toString() || '');
        setHeight(userData.height?.toString() || '');
        setWeight(userData.weight?.toString() || '');
        setFitnessGoal(userData.fitnessGoal || '');
        setProfileImage(userData.profileImage || null);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const pickImage = async () => {
    const options: ImageLibraryOptions = { mediaType: 'photo', quality: 1, selectionLimit: 1 };
    const result = await launchImageLibrary(options);
    if (result.didCancel) return;
    const asset = result.assets && result.assets[0];
    if (asset?.uri) setProfileImage(asset.uri);
  };

  const takePhoto = async () => {
    const options: CameraOptions = { mediaType: 'photo', quality: 1, saveToPhotos: true };
    const result = await launchCamera(options);
    if (result.didCancel) return;
    const asset = result.assets && result.assets[0];
    if (asset?.uri) setProfileImage(asset.uri);
  };

  const showImagePicker = () => {
    Alert.alert('Select Profile Picture', 'Choose how you want to set your profile picture', [
      { text: 'Camera', onPress: takePhoto },
      { text: 'Photo Library', onPress: pickImage },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSaveProfile = async () => {
    if (!firstName || !lastName || !age || !height || !weight || !fitnessGoal) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (!user) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    setLoading(true);
    try {
      const userProfile = {
        firstName,
        lastName,
        age: parseInt(age),
        height: parseFloat(height),
        weight: parseFloat(weight),
        fitnessGoal,
        profileImage,
        updatedAt: new Date(),
      };

      await setDoc(doc(db, 'users', user.uid), userProfile, { merge: true });

      Alert.alert('Success!', 'Your profile has been updated successfully!');
      setIsEditing(false);
    } catch (error: any) {
      Alert.alert('Error', 'Failed to update profile: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: async () => {
          try {
            await logout();
          } catch (e: any) {
            Alert.alert('Error', e?.message ?? 'Failed to logout');
          }
        }},
      ]
    );
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <Text style={styles.title}>Profile</Text>
          <TouchableOpacity style={styles.editButton} onPress={() => setIsEditing(!isEditing)}>
            <Text style={styles.editButtonText}>{isEditing ? 'Cancel' : 'Edit'}</Text>
          </TouchableOpacity>
        </View>

        {/* Profile Picture */}
        <View style={styles.profileImageContainer}>
          <TouchableOpacity
            style={styles.profileImageWrapper}
            onPress={isEditing ? showImagePicker : undefined}
            disabled={!isEditing}
          >
            {profileImage ? (
              <Image source={{ uri: profileImage }} style={styles.profileImage} />
            ) : (
              <View style={styles.placeholderImage}>
                <Text style={styles.placeholderText}>{firstName ? firstName[0] : '?'}</Text>
              </View>
            )}
            {isEditing && (
              <View style={styles.cameraIcon}>
                <Text style={styles.cameraIconText}>📷</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Profile Form */}
        <View style={styles.form}>
          {/* Name row */}
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>First Name</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                placeholder="First name"
                value={firstName}
                onChangeText={setFirstName}
                autoCapitalize="words"
                editable={isEditing}
              />
            </View>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Last Name</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                placeholder="Last name"
                value={lastName}
                onChangeText={setLastName}
                autoCapitalize="words"
                editable={isEditing}
              />
            </View>
          </View>

          {/* Age / Height row */}
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Age</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                placeholder="Age"
                value={age}
                onChangeText={setAge}
                keyboardType="numeric"
                editable={isEditing}
              />
            </View>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Height (cm)</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                placeholder="Height"
                value={height}
                onChangeText={setHeight}
                keyboardType="numeric"
                editable={isEditing}
              />
            </View>
          </View>

          {/* Weight */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Weight (kg)</Text>
            <TextInput
              style={[styles.input, !isEditing && styles.inputDisabled]}
              placeholder="Weight"
              value={weight}
              onChangeText={setWeight}
              keyboardType="numeric"
              editable={isEditing}
            />
          </View>

          {/* Fitness Goals */}
          <View style={styles.inputContainer}>
            <Text style={styles.label}>Fitness Goal</Text>
            <View style={styles.goalContainer}>
              {fitnessGoals.map((goal) => (
                <TouchableOpacity
                  key={goal}
                  style={[
                    styles.goalButton,
                    fitnessGoal === goal && styles.goalButtonSelected,
                    !isEditing && styles.goalButtonDisabled,
                  ]}
                  onPress={() => isEditing && setFitnessGoal(goal)}
                  disabled={!isEditing}
                >
                  <Text
                    style={[
                      styles.goalButtonText,
                      fitnessGoal === goal && styles.goalButtonTextSelected,
                    ]}
                  >
                    {goal}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {isEditing && (
            <TouchableOpacity
              style={[styles.button, styles.primaryButton]}
              onPress={handleSaveProfile}
              disabled={loading}
            >
              <Text style={styles.buttonText}>{loading ? 'Saving...' : 'Save Changes'}</Text>
            </TouchableOpacity>
          )}

          {/* Settings Button */}
          <TouchableOpacity
            style={[styles.button, styles.settingsButton]}
            onPress={() => setSettingsVisible(true)}
          >
            <Text style={styles.buttonText}>Settings</Text>
          </TouchableOpacity>

          {/* Logout */}
          <TouchableOpacity style={[styles.button, styles.logoutButton]} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Settings Modal */}
        <SettingsModal
          visible={settingsVisible}
          onClose={() => setSettingsVisible(false)}
          volume={volume}
          setVolume={setVolume}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  scrollContainer: { flexGrow: 1, padding: 20, paddingTop: 40 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#2c3e50' },
  editButton: { backgroundColor: '#3498db', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  editButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  profileImageContainer: { alignItems: 'center', marginBottom: 30 },
  profileImageWrapper: { position: 'relative' },
  profileImage: { width: 120, height: 120, borderRadius: 60 },
  placeholderImage: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#bdc3c7', justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 48, fontWeight: 'bold', color: '#ffffff' },
  cameraIcon: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#3498db', borderRadius: 20, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  cameraIconText: { fontSize: 20 },
  form: { width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  inputContainer: { marginBottom: 20 },
  halfWidth: { width: '48%' },
  label: { fontSize: 16, fontWeight: '600', color: '#2c3e50', marginBottom: 8 },
  input: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e1e8ed', borderRadius: 12, padding: 16, fontSize: 16, color: '#2c3e50' },
  inputDisabled: { backgroundColor: '#ecf0f1', color: '#7f8c8d' },
  goalContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalButton: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e1e8ed', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, marginBottom: 8 },
  goalButtonSelected: { backgroundColor: '#3498db', borderColor: '#3498db' },
  goalButtonDisabled: { backgroundColor: '#ecf0f1', borderColor: '#bdc3c7' },
  goalButtonText: { color: '#2c3e50', fontSize: 14, fontWeight: '500' },
  goalButtonTextSelected: { color: '#ffffff' },
  button: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 16 },
  primaryButton: { backgroundColor: '#3498db' },
  settingsButton: { backgroundColor: '#2ecc71' },
  logoutButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#e74c3c' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  logoutButtonText: { color: '#e74c3c', fontSize: 16, fontWeight: '600' },
});
