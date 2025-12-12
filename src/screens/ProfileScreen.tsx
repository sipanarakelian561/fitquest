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
import { doc, getDoc, setDoc, updateDoc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import SettingsModal from '../components/SettingsModal';
import app from '../config/firebase';
import { getStorage as getWebStorage, ref as webStorageRef, uploadBytes, getDownloadURL as webGetDownloadURL } from 'firebase/storage';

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

  const [tdee, setTdee] = useState<number | null>(null);
  const [tdeeGoal, setTdeeGoal] = useState<number | null>(null);

  const [settingsVisible, setSettingsVisible] = useState(false);
  const [volume, setVolume] = useState(50);

  // Stats and upgrade points
  const [level, setLevel] = useState(1);
  const [baseStrength, setBaseStrength] = useState(0);
  const [baseStamina, setBaseStamina] = useState(0);
  const [baseEndurance, setBaseEndurance] = useState(0);
  const [baseAgility, setBaseAgility] = useState(0);
  const [upgradePoints, setUpgradePoints] = useState(0);
  const [workoutsCompleted, setWorkoutsCompleted] = useState(0);
  const [strengthScore, setStrengthScore] = useState(0);
  const [enduranceScore, setEnduranceScore] = useState(0);
  const [questBuffMultiplier, setQuestBuffMultiplier] = useState(1);

  const { user, logout } = useAuth();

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

  // Real-time listener for stats and upgrade points
  useEffect(() => {
    if (!user) return;
    const userRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userRef, (snap) => {
      const data = snap.data() || {};
      setLevel(Number(data.level ?? 1));
      setBaseStrength(Number(data.baseStrength ?? 0));
      setBaseStamina(Number(data.baseStamina ?? 0));
      setBaseEndurance(Number(data.baseEndurance ?? 0));
      setBaseAgility(Number(data.baseAgility ?? 0));
      setUpgradePoints(Number(data.statUpgradePoints ?? 0));
      setFitnessGoal(data.fitnessGoal || '');
      setWorkoutsCompleted(Number(data.workoutsCompleted ?? 0));
      setStrengthScore(Number(data.strengthScore ?? 0));
      setEnduranceScore(Number(data.enduranceScore ?? 0));
      
      // Check if quest buff has expired (2 hours)
      const multiplier = typeof data.questBuffMultiplier === 'number' ? data.questBuffMultiplier : 1;
      const buffAppliedAt = data.questBuffAppliedAt;
      
      if (multiplier === 1.1 && buffAppliedAt) {
        const now = Date.now();
        const buffTime = new Date(buffAppliedAt).getTime();
        const twoHoursInMs = 2 * 60 * 60 * 1000;
        
        if (now - buffTime > twoHoursInMs) {
          // Buff expired, reset to 1
          updateDoc(userRef, {
            questBuffMultiplier: 1,
          }).catch(() => {
            // Ignore errors
          });
          setQuestBuffMultiplier(1);
        } else {
          setQuestBuffMultiplier(1.1);
        }
      } else {
        setQuestBuffMultiplier(multiplier);
      }
    });
    return () => unsubscribe();
  }, [user]);

  // Proactively request gallery permission so the picker is ready on Android
  useEffect(() => {
    (async () => {
      if (Platform.OS === 'android') {
        await requestGalleryPermission();
      }
    })();
  }, []);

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

        // 🔹 New calorie stats
        setTdee(userData.tdee || null);
        setTdeeGoal(userData.tdeeGoal || null);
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
        updatedAt: new Date(),
      };
      await setDoc(doc(db, 'users', user.uid), userProfile, { merge: true });
      Alert.alert('Success!', 'Your profile has been updated successfully!');
      setIsEditing(false);
      loadUserProfile();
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

  // 🔹 helper: generate a calorie message
  const getCalorieMessage = () => {
    if (!tdeeGoal) return 'Calories not available';
    if (fitnessGoal === 'Weight Loss') return `${tdeeGoal} kcal/day (cutting)`;
    if (fitnessGoal === 'Muscle Gain') return `${tdeeGoal} kcal/day (bulking)`;
    if (fitnessGoal === 'General Fitness') return `${tdeeGoal} kcal/day (maintenance)`;
    return `${tdeeGoal} kcal/day`;
  };

  // Calculate base stats (matching BattleScreen exactly)
  const calculateStats = () => {
    // Base attributes (fixed, not scaling with level)
    const base = 5;
    // Add user's base stat upgrades (only way stats increase)
    let strength = base + baseStrength;
    let stamina = base + baseStamina;
    let endurance = base + baseEndurance;
    let agility = base + baseAgility;

    // Apply fitness goal bonuses
    switch (fitnessGoal) {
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
    }

    // Workouts-based bonuses (matching BattleScreen)
    strength += Math.floor(strengthScore / 10);
    stamina += Math.floor(workoutsCompleted / 5);
    endurance += Math.floor(enduranceScore / 10);

    // Daily quest buff (matching BattleScreen)
    const questBuff = questBuffMultiplier;

    strength = Math.max(1, Math.round(strength * questBuff));
    stamina = Math.max(1, Math.round(stamina * questBuff));
    endurance = Math.max(1, Math.round(endurance * questBuff));
    agility = Math.max(1, Math.round(agility * questBuff));

    return { strength, stamina, endurance, agility };
  };

  const stats = calculateStats();

  // Upgrade a stat
  const upgradeStat = async (statName: 'strength' | 'stamina' | 'endurance' | 'agility') => {
    if (!user || upgradePoints <= 0) {
      Alert.alert('No Upgrade Points', 'You need upgrade points to increase stats. Level up to earn upgrade points!');
      return;
    }

    try {
      const userRef = doc(db, 'users', user.uid);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('User not found');
        
        const data = snap.data() || {};
        const currentPoints = Number(data.statUpgradePoints ?? 0);
        if (currentPoints <= 0) throw new Error('No upgrade points available');

        const statField = `base${statName.charAt(0).toUpperCase() + statName.slice(1)}` as 'baseStrength' | 'baseStamina' | 'baseEndurance' | 'baseAgility';
        const currentStat = Number(data[statField] ?? 0);

        tx.update(userRef, {
          [statField]: currentStat + 1,
          statUpgradePoints: currentPoints - 1,
        });
      });

      Alert.alert('Success!', `${statName.charAt(0).toUpperCase() + statName.slice(1)} increased by 1!`);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to upgrade stat');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Profile</Text>
          <TouchableOpacity style={styles.editButton} onPress={() => setIsEditing(!isEditing)}>
            <Text style={styles.editButtonText}>{isEditing ? 'Cancel' : 'Edit'}</Text>
          </TouchableOpacity>
        </View>

        {/* Profile Picture */}
        <View style={styles.profileImageContainer}>
          <TouchableOpacity
            style={styles.profileImageWrapper}
            onPress={showImagePicker}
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

          {/* 🔹 Calorie Stats Display */}
          {tdeeGoal && (
            <View style={styles.calorieCard}>
              <Text style={styles.calorieHeader}>Calorie Statistics</Text>
              <Text style={styles.calorieText}>
                {getCalorieMessage()}
              </Text>
              {tdee && (
                <Text style={styles.subText}>Base TDEE: {tdee} kcal/day</Text>
              )}
            </View>
          )}
        </View>

        {/* Stats Section */}
        <View style={styles.statsContainer}>
          <View style={styles.statsHeader}>
            <Text style={styles.statsTitle}>Battle Stats</Text>
            {upgradePoints > 0 && (
              <View style={styles.upgradePointsBadge}>
                <Text style={styles.upgradePointsText}>{upgradePoints} Upgrade Point{upgradePoints > 1 ? 's' : ''}</Text>
              </View>
            )}
          </View>

          {/* Strength */}
          <View style={styles.statRow}>
            <View style={styles.statInfo}>
              <Text style={styles.statLabel}>Strength</Text>
              <Text style={styles.statValue}>{stats.strength}</Text>
            </View>
            {upgradePoints > 0 && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => upgradeStat('strength')}
              >
                <Text style={styles.upgradeButtonText}>+1</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Stamina */}
          <View style={styles.statRow}>
            <View style={styles.statInfo}>
              <Text style={styles.statLabel}>Stamina</Text>
              <Text style={styles.statValue}>{stats.stamina}</Text>
            </View>
            {upgradePoints > 0 && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => upgradeStat('stamina')}
              >
                <Text style={styles.upgradeButtonText}>+1</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Endurance */}
          <View style={styles.statRow}>
            <View style={styles.statInfo}>
              <Text style={styles.statLabel}>Endurance</Text>
              <Text style={styles.statValue}>{stats.endurance}</Text>
            </View>
            {upgradePoints > 0 && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => upgradeStat('endurance')}
              >
                <Text style={styles.upgradeButtonText}>+1</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Agility */}
          <View style={styles.statRow}>
            <View style={styles.statInfo}>
              <Text style={styles.statLabel}>Agility</Text>
              <Text style={styles.statValue}>{stats.agility}</Text>
            </View>
            {upgradePoints > 0 && (
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => upgradeStat('agility')}
              >
                <Text style={styles.upgradeButtonText}>+1</Text>
              </TouchableOpacity>
            )}
          </View>

          {upgradePoints === 0 && (
            <Text style={styles.noUpgradePointsText}>
              Level up to earn upgrade points!
            </Text>
          )}
        </View>

        {/* Profile Form */}
        <View style={styles.form}>
          {/* Name Row */}
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>First Name</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                value={firstName}
                onChangeText={setFirstName}
                editable={isEditing}
              />
            </View>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Last Name</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
                value={lastName}
                onChangeText={setLastName}
                editable={isEditing}
              />
            </View>
          </View>

          {/* Age / Height Row */}
          <View style={styles.row}>
            <View style={[styles.inputContainer, styles.halfWidth]}>
              <Text style={styles.label}>Age</Text>
              <TextInput
                style={[styles.input, !isEditing && styles.inputDisabled]}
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
              value={weight}
              onChangeText={setWeight}
              keyboardType="numeric"
              editable={isEditing}
            />
          </View>

          {/* Fitness Goal */}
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
            <TouchableOpacity style={[styles.button, styles.primaryButton]} onPress={handleSaveProfile} disabled={loading}>
              <Text style={styles.buttonText}>{loading ? 'Saving...' : 'Save Changes'}</Text>
            </TouchableOpacity>
          )}

          {/* Settings / Logout */}
          <TouchableOpacity style={[styles.button, styles.settingsButton]} onPress={() => setSettingsVisible(true)}>
            <Text style={styles.buttonText}>Settings</Text>
          </TouchableOpacity>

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

const palette = {
    background: '#0a1543',   // main deep blue background
    surface: '#132a73',      // secondary section background
    border: '#19327f',       // border/divider
    primary: '#1b45d7',      // primary accent
    highlight: '#021fa0',    // interactive accent
    textPrimary: '#ffffff',  // readable white
    textSecondary: '#b0c4ff',// muted blue-gray
  };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  scrollContainer: { flexGrow: 1, padding: 20, paddingTop: 40 },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  title: { fontSize: 28, fontWeight: 'bold', color: palette.textPrimary },
  editButton: {
    backgroundColor: palette.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  editButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  backButton: { marginRight: 10, padding: 6 },
  backArrow: { fontSize: 24, color: palette.textPrimary, fontWeight: 'bold' },

  profileImageContainer: { alignItems: 'center', marginBottom: 30 },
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
  goalButtonDisabled: { backgroundColor: '#1a2f66', borderColor: '#274a9a' },
  goalButtonText: { color: palette.textPrimary, fontSize: 14, fontWeight: '500' },
  goalButtonTextSelected: { color: '#fff' },

  button: { borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 16 },
  primaryButton: { backgroundColor: palette.primary },
  settingsButton: { backgroundColor: palette.highlight },
  logoutButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#e74c3c' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  logoutButtonText: { color: '#e74c3c', fontSize: 16, fontWeight: '600' },

  statsContainer: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: palette.border,
  },
  statsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  statsTitle: { fontSize: 20, fontWeight: 'bold', color: palette.textPrimary },
  upgradePointsBadge: {
    backgroundColor: palette.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  upgradePointsText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  statInfo: { flex: 1 },
  statLabel: { fontSize: 16, color: palette.textSecondary, marginBottom: 4 },
  statValue: { fontSize: 24, fontWeight: 'bold', color: palette.textPrimary },
  upgradeButton: {
    backgroundColor: palette.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  upgradeButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  noUpgradePointsText: {
    textAlign: 'center',
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 8,
    fontStyle: 'italic',
  },
});
