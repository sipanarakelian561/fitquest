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
  PermissionsAndroid,
} from 'react-native';
import { launchCamera, launchImageLibrary, CameraOptions, ImageLibraryOptions } from 'react-native-image-picker';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import app from '../config/firebase';
import { getStorage as getWebStorage, ref as webStorageRef, uploadBytes, getDownloadURL as webGetDownloadURL } from 'firebase/storage';

interface ProfileScreenProps {
  navigation: any;
}

type Gender = 'Male' | 'Female' | 'Other' | '';
type ActivityLevel = 'Sedentary' | 'Light' | 'Active' | 'Very Active' | '';

export default function ProfileScreen({ navigation }: ProfileScreenProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [fitnessGoal, setFitnessGoal] = useState('');

  const [gender, setGender] = useState<Gender>('');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('');

  // NEW: lifts
  const [squat, setSquat] = useState('');
  const [bench, setBench] = useState('');
  const [deadlift, setDeadlift] = useState('');

  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Edit Settings mode
  const [isEditing, setIsEditing] = useState(false);

  const [tdee, setTdee] = useState<number | null>(null);
  const [tdeeGoal, setTdeeGoal] = useState<number | null>(null);


  const { user, logout } = useAuth();

  const fitnessGoals = [
    'Weight Loss',
    'Muscle Gain',
    'General Fitness',
    'Endurance Training',
    'Strength Training',
  ];

  const genders: Gender[] = ['Male', 'Female', 'Other'];
  const activityLevels: ActivityLevel[] = ['Sedentary', 'Light', 'Active', 'Very Active'];

  useEffect(() => {
    loadUserProfile();
  }, [user]);

  useEffect(() => {
    (async () => {
      if (Platform.OS === 'android') {
        await requestGalleryPermission();
      }
    })();
  }, []);

  const calculateTDEE = (g: Gender, w: number, h: number, a: number, activity: ActivityLevel) => {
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

  const loadUserProfile = async () => {
    if (!user) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData: any = userDoc.data();

        setFirstName(userData.firstName || '');
        setLastName(userData.lastName || '');
        setAge(userData.age?.toString() || '');
        setHeight(userData.height?.toString() || '');
        setWeight(userData.weight?.toString() || '');
        setFitnessGoal(userData.fitnessGoal || '');
        setProfileImage(userData.profileImage || null);

        setGender((userData.gender as Gender) || '');
        setActivityLevel((userData.activityLevel as ActivityLevel) || '');

        // NEW: lifts
        setSquat(userData.squat != null ? String(userData.squat) : '');
        setBench(userData.bench != null ? String(userData.bench) : '');
        setDeadlift(userData.deadlift != null ? String(userData.deadlift) : '');

        setTdee(typeof userData.tdee === 'number' ? userData.tdee : null);
        setTdeeGoal(typeof userData.tdeeGoal === 'number' ? userData.tdeeGoal : null);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const requestGalleryPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
      const perm =
        Platform.Version >= 33
          ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
          : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
      const already = await PermissionsAndroid.check(perm);
      if (already) return true;
      const status = await PermissionsAndroid.request(perm);
      return status === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  };

  const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
      const perm = PermissionsAndroid.PERMISSIONS.CAMERA;
      const already = await PermissionsAndroid.check(perm);
      if (already) return true;
      const status = await PermissionsAndroid.request(perm);
      return status === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  };

  const pickImage = async () => {
    const ok = await requestGalleryPermission();
    if (!ok) {
      Alert.alert('Permission required', 'Please allow Photos permission in Settings to pick an image.');
      return;
    }
    const options: ImageLibraryOptions = { mediaType: 'photo', quality: 1, selectionLimit: 1 };
    const result = await launchImageLibrary(options);
    if (result.didCancel) return;
    const asset = result.assets && result.assets[0];
    if (asset?.uri) {
      await uploadAndSaveProfileImage(asset.uri, asset.type || undefined);
    }
  };

  const takePhoto = async () => {
    const ok = await requestCameraPermission();
    if (!ok) {
      Alert.alert('Permission required', 'Please allow Camera permission in Settings to take a photo.');
      return;
    }
    const options: CameraOptions = { mediaType: 'photo', quality: 1, saveToPhotos: true };
    const result = await launchCamera(options);
    if (result.didCancel) return;
    const asset = result.assets && result.assets[0];
    if (asset?.uri) {
      await uploadAndSaveProfileImage(asset.uri, asset.type || undefined);
    }
  };

  const showImagePicker = () => {
    if (!isEditing) return;
    Alert.alert('Select Profile Picture', 'Choose how you want to set your profile picture', [
      { text: 'Camera', onPress: takePhoto },
      { text: 'Photo Library', onPress: pickImage },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSaveProfile = async () => {
    if (
      !firstName || !lastName || !age || !height || !weight || !fitnessGoal ||
      !gender || !activityLevel
    ) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (!user) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    const parsedAge = parseInt(age, 10);
    const parsedHeight = parseFloat(height);
    const parsedWeight = parseFloat(weight);

    if (Number.isNaN(parsedAge) || Number.isNaN(parsedHeight) || Number.isNaN(parsedWeight)) {
      Alert.alert('Error', 'Age, height, and weight must be valid numbers.');
      return;
    }

    // NEW: lifts parsing (optional)
    const parsedSquat = squat ? parseFloat(squat) : null;
    const parsedBench = bench ? parseFloat(bench) : null;
    const parsedDeadlift = deadlift ? parseFloat(deadlift) : null;

    if (
      (squat && Number.isNaN(parsedSquat)) ||
      (bench && Number.isNaN(parsedBench)) ||
      (deadlift && Number.isNaN(parsedDeadlift))
    ) {
      Alert.alert('Error', 'Squat, Bench, and Deadlift must be valid numbers.');
      return;
    }

    const newTdee = calculateTDEE(gender, parsedWeight, parsedHeight, parsedAge, activityLevel);
    const newTdeeGoal = calculateTDEEGoal(newTdee, fitnessGoal);

    setLoading(true);
    try {
      const userProfile = {
        firstName,
        lastName,
        gender,
        activityLevel,
        age: parsedAge,
        height: parsedHeight,
        weight: parsedWeight,
        fitnessGoal,
        tdee: newTdee,
        tdeeGoal: newTdeeGoal,

        // NEW: lifts saved into the user doc
        squat: parsedSquat,
        bench: parsedBench,
        deadlift: parsedDeadlift,

        updatedAt: new Date(),
      };

      await setDoc(doc(db, 'users', user.uid), userProfile, { merge: true });

      setTdee(newTdee);
      setTdeeGoal(newTdeeGoal);

      Alert.alert('Success!', 'Your profile has been updated successfully!');
      setIsEditing(false);
    } catch (error: any) {
      Alert.alert('Error', 'Failed to update profile: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
          } catch (e: any) {
            Alert.alert('Error', e?.message ?? 'Failed to logout');
          }
        },
      },
    ]);
  };

  const uploadAndSaveProfileImage = async (uri: string, mime?: string) => {
    if (!user) return;
    try {
      setLoading(true);
      const uriToBlob = (u: string) =>
        new Promise<Blob>((resolve, reject) => {
          try {
            const xhr = new XMLHttpRequest();
            xhr.onload = function () {
              resolve(xhr.response);
            };
            xhr.onerror = function () {
              reject(new Error('Could not convert file to blob'));
            };
            xhr.responseType = 'blob';
            xhr.open('GET', u, true);
            xhr.send(null);
          } catch (e) {
            reject(e);
          }
        });
      const extMatch = uri.split('?')[0].split('.');
      const ext = extMatch.length > 1 ? extMatch.pop() : 'jpg';
      const path = `users/${user.uid}/profile_${Date.now()}.${ext}`;
      const storage = getWebStorage(app);
      const ref = webStorageRef(storage, path);
      const blob = await uriToBlob(uri);
      const contentType = mime && mime.startsWith('image/') ? mime : 'image/jpeg';
      await uploadBytes(ref, blob, { contentType });
      const url = await webGetDownloadURL(ref);
      setProfileImage(url);
      await setDoc(doc(db, 'users', user.uid), { profileImage: url, updatedAt: new Date() }, { merge: true });
    } catch (e: any) {
      Alert.alert('Upload failed', e?.message ?? 'Could not upload profile image.');
    } finally {
      setLoading(false);
    }
  };

  const getCalorieMessage = () => {
    if (!tdeeGoal) return 'Calories not available';
    if (fitnessGoal === 'Weight Loss') return `${tdeeGoal} kcal/day (cutting)`;
    if (fitnessGoal === 'Muscle Gain') return `${tdeeGoal} kcal/day (bulking)`;
    if (fitnessGoal === 'General Fitness') return `${tdeeGoal} kcal/day (maintenance)`;
    return `${tdeeGoal} kcal/day`;
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          <Text style={styles.titleCentered} pointerEvents="none">
            Profile
          </Text>
          {/* Spacer keeps title visually centered */}
          <View style={styles.headerSpacer} />
        </View>


        {/* Profile Picture */}
        <View style={styles.profileImageContainer}>
          <TouchableOpacity style={styles.profileImageWrapper} onPress={showImagePicker}>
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

          {/* Calorie Stats Display */}
          {tdeeGoal && (
            <View style={styles.calorieCard}>
              <Text style={styles.calorieHeader}>Calorie Statistics</Text>
              <Text style={styles.calorieText}>{getCalorieMessage()}</Text>
              {tdee && <Text style={styles.subText}>Base TDEE: {tdee} kcal/day</Text>}
            </View>
          )}
        </View>

        {/* NEW: Lifts section (between calorie stats and Edit Settings button) */}
        <View style={styles.liftsCard}>
          <Text style={styles.liftsHeader}>Your Lifts</Text>

          <View style={styles.liftsRow}>
            <View style={styles.liftInputWrap}>
              <Text style={styles.liftsLabel}>Squat</Text>
              <TextInput
                style={[styles.liftsInput, !isEditing && styles.inputDisabled]}
                value={squat}
                onChangeText={setSquat}
                keyboardType="numeric"
                editable={isEditing}
                placeholder="lbs"
                placeholderTextColor={palette.textSecondary}
              />
            </View>

            <View style={styles.liftInputWrap}>
              <Text style={styles.liftsLabel}>Bench</Text>
              <TextInput
                style={[styles.liftsInput, !isEditing && styles.inputDisabled]}
                value={bench}
                onChangeText={setBench}
                keyboardType="numeric"
                editable={isEditing}
                placeholder="lbs"
                placeholderTextColor={palette.textSecondary}
              />
            </View>

            <View style={styles.liftInputWrap}>
              <Text style={styles.liftsLabel}>Deadlift</Text>
              <TextInput
                style={[styles.liftsInput, !isEditing && styles.inputDisabled]}
                value={deadlift}
                onChangeText={setDeadlift}
                keyboardType="numeric"
                editable={isEditing}
                placeholder="lbs"
                placeholderTextColor={palette.textSecondary}
              />
            </View>
          </View>

          {!isEditing && <Text style={styles.liftsHint}>Tap “Edit Settings” to update lifts.</Text>}
        </View>

        {/* HIDE ALL PROFILE FIELDS unless Edit Settings is on */}
        {isEditing && (
          <View style={styles.form}>
            {/* Name Row */}
            <View style={styles.row}>
              <View style={[styles.inputContainer, styles.halfWidth]}>
                <Text style={styles.label}>First Name</Text>
                <TextInput style={styles.input} value={firstName} onChangeText={setFirstName} />
              </View>
              <View style={[styles.inputContainer, styles.halfWidth]}>
                <Text style={styles.label}>Last Name</Text>
                <TextInput style={styles.input} value={lastName} onChangeText={setLastName} />
              </View>
            </View>

            {/* Gender */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Gender</Text>
              <View style={styles.goalContainer}>
                {genders.map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[styles.goalButton, gender === g && styles.goalButtonSelected]}
                    onPress={() => setGender(g)}
                    disabled={loading}
                  >
                    <Text style={[styles.goalButtonText, gender === g && styles.goalButtonTextSelected]}>{g}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Activity Level */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Workout Frequency</Text>
              <View style={styles.goalContainer}>
                {activityLevels.map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    style={[styles.goalButton, activityLevel === lvl && styles.goalButtonSelected]}
                    onPress={() => setActivityLevel(lvl)}
                    disabled={loading}
                  >
                    <Text style={[styles.goalButtonText, activityLevel === lvl && styles.goalButtonTextSelected]}>{lvl}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Age / Height Row */}
            <View style={styles.row}>
              <View style={[styles.inputContainer, styles.halfWidth]}>
                <Text style={styles.label}>Age</Text>
                <TextInput style={styles.input} value={age} onChangeText={setAge} keyboardType="numeric" />
              </View>
              <View style={[styles.inputContainer, styles.halfWidth]}>
                <Text style={styles.label}>Height (cm)</Text>
                <TextInput style={styles.input} value={height} onChangeText={setHeight} keyboardType="numeric" />
              </View>
            </View>

            {/* Weight */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Weight (kg)</Text>
              <TextInput style={styles.input} value={weight} onChangeText={setWeight} keyboardType="numeric" />
            </View>

            {/* Fitness Goal */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Fitness Goal</Text>
              <View style={styles.goalContainer}>
                {fitnessGoals.map((goal) => (
                  <TouchableOpacity
                    key={goal}
                    style={[styles.goalButton, fitnessGoal === goal && styles.goalButtonSelected]}
                    onPress={() => setFitnessGoal(goal)}
                    disabled={loading}
                  >
                    <Text style={[styles.goalButtonText, fitnessGoal === goal && styles.goalButtonTextSelected]}>{goal}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Save */}
            <TouchableOpacity style={[styles.button, styles.primaryButton]} onPress={handleSaveProfile} disabled={loading}>
              <Text style={styles.buttonText}>{loading ? 'Saving...' : 'Save Changes'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Bottom: Edit Settings button (where Settings used to be) */}
        <TouchableOpacity
          style={[styles.button, styles.primaryButton]}
          onPress={() => setIsEditing(!isEditing)}
          disabled={loading}
        >
          <Text style={styles.buttonText}>{isEditing ? 'Cancel Editing' : 'Edit Settings'}</Text>
        </TouchableOpacity>

        {/* Logout */}
        <TouchableOpacity style={[styles.button, styles.logoutButton]} onPress={handleLogout} disabled={loading}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const palette = {
  background: '#0a1543',
  surface: '#132a73',
  border: '#19327f',
  primary: '#1b45d7',
  highlight: '#021fa0',
  textPrimary: '#ffffff',
  textSecondary: '#b0c4ff',
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  scrollContainer: { flexGrow: 1, padding: 20, paddingTop: 40 },

  header: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 30,
  position: 'relative', // ensure absolute children position correctly
},

backButton: {
  marginRight: 10,
  padding: 6,
  zIndex: 2,           // keep it above the centered title
},

  titleCentered: {
  position: 'absolute',
  left: 0,
  right: 0,
  textAlign: 'center',
  fontSize: 28,
  fontWeight: 'bold',
  color: palette.textPrimary,
},

headerSpacer: {
  width: 32, // roughly matches back button width
},

  title: { fontSize: 28, fontWeight: 'bold', color: palette.textPrimary },
  backArrow: { fontSize: 24, color: palette.textPrimary, fontWeight: 'bold' },

  profileImageContainer: { alignItems: 'center', marginBottom: 20 },
  profileImageWrapper: { position: 'relative' },
  profileImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: palette.primary,
  },
  placeholderImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: palette.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: { fontSize: 48, fontWeight: 'bold', color: palette.textPrimary },
  cameraIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: palette.highlight,
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIconText: { fontSize: 20 },

  calorieCard: {
    marginTop: 16,
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 12,
    width: '80%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: palette.border,
  },
  calorieHeader: { fontSize: 16, fontWeight: '700', color: palette.primary, marginBottom: 4 },
  calorieText: { fontSize: 15, color: palette.textPrimary, fontWeight: '500' },
  subText: { fontSize: 13, color: palette.textSecondary, marginTop: 4 },

  // NEW: lifts card styles
  liftsCard: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: 16,
  },
  liftsHeader: {
    fontSize: 16,
    fontWeight: '700',
    color: palette.primary,
    marginBottom: 10,
    textAlign: 'center',
  },
  liftsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  liftInputWrap: { flex: 1 },
  liftsLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 6,
    textAlign: 'center',
  },
  liftsInput: {
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 10,
    fontSize: 14,
    color: palette.textPrimary,
    textAlign: 'center',
  },
  liftsHint: {
    marginTop: 10,
    fontSize: 12,
    color: palette.textSecondary,
    textAlign: 'center',
  },

  form: { width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  inputContainer: { marginBottom: 20 },
  halfWidth: { width: '48%' },
  label: { fontSize: 16, fontWeight: '600', color: palette.textPrimary, marginBottom: 8 },
  input: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: palette.textPrimary,
  },
  inputDisabled: { backgroundColor: '#1d2b5f', color: palette.textSecondary },

  goalContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalButton: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
  },
  goalButtonSelected: { backgroundColor: palette.primary, borderColor: palette.primary },
  goalButtonText: { color: palette.textPrimary, fontSize: 14, fontWeight: '500' },
  goalButtonTextSelected: { color: '#fff' },

  button: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 16 },
  primaryButton: { backgroundColor: palette.primary },
  logoutButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#e74c3c' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  logoutButtonText: { color: '#e74c3c', fontSize: 16, fontWeight: '600' },
});
