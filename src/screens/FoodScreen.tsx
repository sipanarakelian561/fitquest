import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Dimensions,
  Alert,
} from 'react-native';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { getTodayHealthSummary, requestHealthPermissions } from '../services/Health';
import { useAuth } from '../contexts/AuthContext';

const { width } = Dimensions.get('window');

export default function FoodScreen() {
  const { user } = useAuth();
  const [selectedMeal, setSelectedMeal] = useState('breakfast');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddFood, setShowAddFood] = useState(false);
  const [foods, setFoods] = useState([]);
  const [entries, setEntries] = useState([]);
  const [showCreateFood, setShowCreateFood] = useState(false);
  const [newFoodName, setNewFoodName] = useState('');
  const [newFoodCalories, setNewFoodCalories] = useState('');
  const [newFoodProtein, setNewFoodProtein] = useState('');
  const [newFoodCarbs, setNewFoodCarbs] = useState('');
  const [newFoodFat, setNewFoodFat] = useState('');
  const [newFoodCategory, setNewFoodCategory] = useState('');
  const [newFoodServing, setNewFoodServing] = useState('100g');
  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];

  const [healthCalories, setHealthCalories] = useState(0);
  const [healthSteps, setHealthSteps] = useState(0);
  const [healthHeartRate, setHealthHeartRate] = useState<number | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);

  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  useEffect(() => {
    if (!user) return;
    const ref = collection(db, 'users', user.uid, 'foods');
    const unsub = onSnapshot(ref, (snap) => {
      const list = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({ id: docSnap.id, ...d });
      });
      setFoods(list);
    });
    return unsub;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'users', user.uid, 'foodEntries'), where('dateKey', '==', todayKey));
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setEntries(list);
    });
    return unsub;
  }, [user, todayKey]);

  // 🔹 Load today's HealthKit data (calories burned, steps, heart rate)
  useEffect(() => {
    (async () => {
      const granted = await requestHealthPermissions();
      if (!granted) {
        setHealthLoaded(true);
        return;
      }
      const summary = await getTodayHealthSummary();
      setHealthCalories(summary.calories);
      setHealthSteps(summary.steps);
      setHealthHeartRate(summary.heartRateAvg);
      setHealthLoaded(true);
    })();
  }, []);

  const filteredFoods = foods.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getMealEntries = (mealType) => entries.filter((e) => e.mealType === mealType);

  const getTotalCalories = () =>
    entries.reduce((t, e) => t + (e.foodCalories * e.quantity) / 100, 0);

  const getNetCalories = () => getTotalCalories() - healthCalories;

  const addFoodToMeal = async (food) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'foodEntries'), {
        mealType: selectedMeal,
        quantity: 100,
        dateKey: todayKey,
        createdAt: serverTimestamp(),
        foodId: food.id,
        foodName: food.name,
        foodCalories: food.calories,
        foodProtein: food.protein,
        foodCarbs: food.carbs,
        foodFat: food.fat,
        foodCategory: food.category,
        foodServing: food.serving,
      });
      setShowAddFood(false);
      setSearchQuery('');
    } catch (e) {
      Alert.alert('Error', 'Failed to add food');
    }
  };

  const removeFoodEntry = (id) => {
    if (!user) return;
    Alert.alert('Remove Food', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteDoc(doc(db, 'users', user.uid, 'foodEntries', id));
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Food Tracker</Text>
        <Text style={styles.subtitle}>Track your daily nutrition</Text>
      </View>

      {/* Summary */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{Math.round(getTotalCalories())}</Text>
          <Text style={styles.summaryLabel}>Eaten</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>
            {healthLoaded ? Math.round(healthCalories) : '...'}
          </Text>
          <Text style={styles.summaryLabel}>Burned</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>
            {healthLoaded ? Math.round(getNetCalories()) : '...'}
          </Text>
          <Text style={styles.summaryLabel}>Net</Text>
        </View>
      </View>

      {/* Meal Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mealTabs}>
        {meals.map((meal) => (
          <TouchableOpacity
            key={meal}
            style={[
              styles.mealTab,
              selectedMeal === meal && styles.mealTabSelected,
            ]}
            onPress={() => setSelectedMeal(meal)}
          >
            <Text
              style={[
                styles.mealTabText,
                selectedMeal === meal && styles.mealTabTextSelected,
              ]}
            >
              {meal.charAt(0).toUpperCase() + meal.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Meal Entries */}
      <View style={styles.mealContainer}>
        <View style={styles.mealHeader}>
          <Text style={styles.mealTitle}>
            {selectedMeal.charAt(0).toUpperCase() + selectedMeal.slice(1)}
          </Text>
          <TouchableOpacity style={styles.addButton} onPress={() => setShowAddFood(true)}>
            <Text style={styles.addButtonText}>+ Add Food</Text>
          </TouchableOpacity>
        </View>

        {getMealEntries(selectedMeal).map((entry) => (
          <View key={entry.id} style={styles.foodEntry}>
            <View style={styles.foodInfo}>
              <Text style={styles.foodName}>{entry.foodName}</Text>
              <Text style={styles.foodServing}>
                {entry.quantity}g • {Math.round(entry.foodCalories * entry.quantity / 100)} cal
              </Text>
            </View>
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => removeFoodEntry(entry.id)}
            >
              <Text style={styles.removeButtonText}>×</Text>
            </TouchableOpacity>
          </View>
        ))}

        {getMealEntries(selectedMeal).length === 0 && (
          <View style={styles.emptyMeal}>
            <Text style={styles.emptyMealText}>No foods added yet</Text>
            <Text style={styles.emptyMealSubtext}>Tap "Add Food" to get started</Text>
          </View>
        )}
      </View>

      {/* Add Food Modal */}
      {showAddFood && (
        <View style={styles.addFoodModal}>
          <View style={styles.addFoodContent}>
            <View style={styles.addFoodHeader}>
              <Text style={styles.addFoodTitle}>Add Food</Text>
              <TouchableOpacity onPress={() => setShowAddFood(false)}>
                <Text style={styles.closeButtonText}>×</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder="Search foods..."
              placeholderTextColor={palette.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <ScrollView style={styles.foodList}>
              {filteredFoods.map((food) => (
                <TouchableOpacity
                  key={food.id}
                  style={styles.foodItem}
                  onPress={() => addFoodToMeal(food)}
                >
                  <View style={styles.foodItemInfo}>
                    <Text style={styles.foodItemName}>{food.name}</Text>
                    <Text style={styles.foodItemDetails}>
                      {food.calories} cal • {food.protein}g protein • {food.serving}
                    </Text>
                  </View>
                  <Text style={styles.addIcon}>+</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      )}
    </ScrollView>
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
  header: { padding: 20, paddingTop: 40, backgroundColor: palette.primary },
  title: { fontSize: 28, fontWeight: 'bold', color: palette.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: 16, color: palette.textSecondary },
  summaryContainer: {
    flexDirection: 'row',
    backgroundColor: palette.surface,
    marginHorizontal: 20,
    marginTop: -10,
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: palette.border,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: 20, fontWeight: 'bold', color: palette.textPrimary },
  summaryLabel: { fontSize: 12, color: palette.textSecondary },
  mealTabs: { padding: 20, paddingTop: 10 },
  mealTab: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: palette.border,
  },
  mealTabSelected: { backgroundColor: palette.primary },
  mealTabText: { color: palette.textSecondary, fontWeight: '500' },
  mealTabTextSelected: { color: palette.textPrimary, fontWeight: '600' },
  mealContainer: { padding: 20, paddingTop: 0 },
  mealHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  mealTitle: { fontSize: 20, fontWeight: 'bold', color: palette.textPrimary },
  addButton: { backgroundColor: palette.primary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  addButtonText: { color: palette.textPrimary, fontWeight: '600' },
  foodEntry: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: palette.border,
  },
  foodInfo: { flex: 1 },
  foodName: { fontSize: 16, fontWeight: '600', color: palette.textPrimary },
  foodServing: { fontSize: 14, color: palette.textSecondary },
  removeButton: {
    backgroundColor: '#ff6b6b',
    borderRadius: 15,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  emptyMeal: { alignItems: 'center', padding: 40, backgroundColor: palette.surface, borderRadius: 12 },
  emptyMealText: { color: palette.textSecondary, fontSize: 16, marginBottom: 4 },
  emptyMealSubtext: { color: palette.textSecondary, fontSize: 14 },
  addFoodModal: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addFoodContent: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    width: width - 40,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: palette.border,
  },
  addFoodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  addFoodTitle: { fontSize: 20, fontWeight: 'bold', color: palette.textPrimary },
  closeButtonText: { color: '#ff6b6b', fontSize: 24, fontWeight: 'bold' },
  searchInput: {
    backgroundColor: palette.background,
    color: palette.textPrimary,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
    padding: 12,
    margin: 20,
  },
  foodList: { maxHeight: 300 },
  foodItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  foodItemInfo: { flex: 1 },
  foodItemName: { color: palette.textPrimary, fontSize: 16, fontWeight: '600' },
  foodItemDetails: { color: palette.textSecondary, fontSize: 14 },
  addIcon: { fontSize: 24, color: palette.primary, fontWeight: 'bold' },
});
