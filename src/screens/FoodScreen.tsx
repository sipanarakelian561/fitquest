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
import { useAuth } from '../contexts/AuthContext';

// @ts-nocheck

const { width } = Dimensions.get('window');

interface FoodScreenProps {
  navigation: any;
}

interface FoodItem {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  category: string;
  serving: string;
}

interface MealEntry {
  id: string;
  food: FoodItem;
  quantity: number;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  timestamp: Date;
}

export default function FoodScreen({ navigation }: FoodScreenProps) {
  const { user } = useAuth();
  const [selectedMeal, setSelectedMeal] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('breakfast');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddFood, setShowAddFood] = useState(false);
  const [entries, setEntries] = useState<MealEntry[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [showCreateFood, setShowCreateFood] = useState(false);
  const [newFoodName, setNewFoodName] = useState('');
  const [newFoodCalories, setNewFoodCalories] = useState('');
  const [newFoodProtein, setNewFoodProtein] = useState('');
  const [newFoodCarbs, setNewFoodCarbs] = useState('');
  const [newFoodFat, setNewFoodFat] = useState('');
  const [newFoodCategory, setNewFoodCategory] = useState('');
  const [newFoodServing, setNewFoodServing] = useState('100g');

  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];

  // Load user's custom food database
  useEffect(() => {
    if (!user) {
      setFoods([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'foods');
    const unsub = onSnapshot(ref, (snapshot) => {
      const list: FoodItem[] = [];
      snapshot.forEach((docSnap) => {
        const d: any = docSnap.data();
        list.push({
          id: docSnap.id,
          name: d.name,
          calories: Number(d.calories ?? 0),
          protein: Number(d.protein ?? 0),
          carbs: Number(d.carbs ?? 0),
          fat: Number(d.fat ?? 0),
          category: d.category ?? 'custom',
          serving: d.serving ?? '100g',
        });
      });
      setFoods(list);
    });
    return unsub;
  }, [user]);

  const todayKey = useMemo(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  useEffect(() => {
    if (!user) {
      setEntries([]);
      return;
    }
    const foodEntriesRef = collection(db, 'users', user.uid, 'foodEntries');
    const q = query(foodEntriesRef, where('dateKey', '==', todayKey));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const next: MealEntry[] = [];
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        next.push({
          id: docSnap.id,
          food: {
            id: data.foodId ?? 'custom',
            name: data.foodName,
            calories: data.foodCalories,
            protein: data.foodProtein ?? 0,
            carbs: data.foodCarbs ?? 0,
            fat: data.foodFat ?? 0,
            category: data.foodCategory ?? 'custom',
            serving: data.foodServing ?? '100g',
          },
          quantity: data.quantity,
          mealType: data.mealType,
          timestamp: data.createdAt?.toDate?.() ?? new Date(),
        });
      });
      setEntries(next);
    });
    return unsubscribe;
  }, [user, todayKey]);

  const filteredFoods = foods.filter(food =>
    food.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getMealEntries = (mealType: string) => {
    return entries.filter(entry => entry.mealType === mealType);
  };

  const getTotalCalories = () => {
    return entries.reduce((total, entry) => {
      return total + (entry.food.calories * entry.quantity / 100);
    }, 0);
  };

  const addFoodToMeal = async (food: FoodItem) => {
    if (!user) {
      Alert.alert('Not signed in', 'Please sign in to log your food.');
      return;
    }
    try {
      const quantity = 100; // default grams
      await addDoc(collection(db, 'users', user.uid, 'foodEntries'), {
        mealType: selectedMeal,
        quantity,
        dateKey: todayKey,
        createdAt: serverTimestamp(),
        // Denormalize food for historical consistency
        foodId: food.id,
        foodName: food.name,
        foodCalories: food.calories,
        foodProtein: food.protein,
        foodCarbs: food.carbs,
        foodFat: food.fat,
        foodCategory: food.category,
        foodServing: food.serving,
      });
      // Log recent activity
      try {
        const calories = Math.round((food.calories * quantity) / 100);
        await addDoc(collection(db, 'users', user.uid, 'activity'), {
          type: 'food_add',
          title: 'Food logged',
          description: `${food.name} • ${selectedMeal}`,
          calories,
          createdAt: serverTimestamp(),
        });
      } catch {}
      setShowAddFood(false);
      setSearchQuery('');
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Failed to add food');
    }
  };

  const handleCreateFood = async () => {
    if (!user) return;
    if (!newFoodName || !newFoodCalories || !newFoodCategory || !newFoodServing) {
      Alert.alert('Missing fields', 'Please fill name, calories, category, and serving.');
      return;
    }
    try {
      const calories = Number(newFoodCalories);
      const protein = Number(newFoodProtein || 0);
      const carbs = Number(newFoodCarbs || 0);
      const fat = Number(newFoodFat || 0);
      const ref = collection(db, 'users', user.uid, 'foods');
      const docRef = await addDoc(ref, {
        name: newFoodName.trim(),
        calories,
        protein,
        carbs,
        fat,
        category: newFoodCategory.trim().toLowerCase(),
        serving: newFoodServing.trim(),
        createdAt: serverTimestamp(),
      });
      // Optionally log activity
      try {
        await addDoc(collection(db, 'users', user.uid, 'activity'), {
          type: 'food_create',
          title: 'Food created',
          description: newFoodName.trim(),
          createdAt: serverTimestamp(),
        });
      } catch {}
      // Reset form
      setNewFoodName('');
      setNewFoodCalories('');
      setNewFoodProtein('');
      setNewFoodCarbs('');
      setNewFoodFat('');
      setNewFoodCategory('');
      setNewFoodServing('100g');
      setShowCreateFood(false);
      // Optional: immediately add this food to the selected meal
      const created = foods.find(f => f.id === docRef.id);
      // If not yet in snapshot, skip auto-add; user can search and add
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Failed to create food');
    }
  };

  const removeFoodEntry = (entryId: string) => {
    if (!user) return;
    const entry = entries.find(e => e.id === entryId);
    Alert.alert(
      'Remove Food',
      'Are you sure you want to remove this food entry?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => {
          try {
            await deleteDoc(doc(db, 'users', user.uid, 'foodEntries', entryId));
            // Log recent activity
            try {
              await addDoc(collection(db, 'users', user.uid, 'activity'), {
                type: 'food_remove',
                title: 'Food removed',
                description: entry ? `${entry.food.name} • ${entry.mealType}` : 'Food entry removed',
                createdAt: serverTimestamp(),
              });
            } catch {}
          } catch (e: any) {
            Alert.alert('Error', e?.message ?? 'Failed to remove entry');
          }
        }}
      ]
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Food Tracker</Text>
        <Text style={styles.subtitle}>Track your daily nutrition</Text>
      </View>

      {/* Daily Summary */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{Math.round(getTotalCalories())}</Text>
          <Text style={styles.summaryLabel}>Calories</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>2,000</Text>
          <Text style={styles.summaryLabel}>Goal</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>
            {Math.round((getTotalCalories() / 2000) * 100)}%
          </Text>
          <Text style={styles.summaryLabel}>Progress</Text>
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
            onPress={() => setSelectedMeal(meal as any)}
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
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowAddFood(true)}
          >
            <Text style={styles.addButtonText}>+ Add Food</Text>
          </TouchableOpacity>
        </View>

        {getMealEntries(selectedMeal).map((entry) => (
          // @ts-ignore - key is a special React prop not in ViewProps typings
          <View key={entry.id} style={styles.foodEntry}>
            <View style={styles.foodInfo}>
              <Text style={styles.foodName}>{entry.food.name}</Text>
              <Text style={styles.foodServing}>
                {entry.quantity}g • {Math.round(entry.food.calories * entry.quantity / 100)} cal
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
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowAddFood(false)}
              >
                <Text style={styles.closeButtonText}>×</Text>
              </TouchableOpacity>
            </View>

            {!showCreateFood && (
              <>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search foods..."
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
                  {filteredFoods.length === 0 && (
                    <View style={{ padding: 16 }}>
                      <Text style={{ color: '#7f8c8d', textAlign: 'center' }}>No foods found</Text>
                    </View>
                  )}
                </ScrollView>

                <TouchableOpacity
                  style={[styles.addButton, { alignSelf: 'center', margin: 16, backgroundColor: '#2c3e50' }]}
                  onPress={() => setShowCreateFood(true)}
                >
                  <Text style={styles.addButtonText}>+ Create Custom Food</Text>
                </TouchableOpacity>
              </>
            )}

            {showCreateFood && (
              <ScrollView style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: '#2c3e50', marginBottom: 12 }}>New Food</Text>
                <TextInput style={styles.input}
                  placeholder="Name"
                  value={newFoodName}
                  onChangeText={setNewFoodName}
                />
                <TextInput style={styles.input}
                  placeholder="Calories (per 100g or per serving)"
                  value={newFoodCalories}
                  onChangeText={setNewFoodCalories}
                  keyboardType="numeric"
                />
                <TextInput style={styles.input}
                  placeholder="Protein (g)"
                  value={newFoodProtein}
                  onChangeText={setNewFoodProtein}
                  keyboardType="numeric"
                />
                <TextInput style={styles.input}
                  placeholder="Carbs (g)"
                  value={newFoodCarbs}
                  onChangeText={setNewFoodCarbs}
                  keyboardType="numeric"
                />
                <TextInput style={styles.input}
                  placeholder="Fat (g)"
                  value={newFoodFat}
                  onChangeText={setNewFoodFat}
                  keyboardType="numeric"
                />
                <TextInput style={styles.input}
                  placeholder="Category (e.g., protein, carbs, fats, fruits, dairy)"
                  value={newFoodCategory}
                  onChangeText={setNewFoodCategory}
                  autoCapitalize="none"
                />
                <TextInput style={styles.input}
                  placeholder="Serving (e.g., 100g, 1 cup)"
                  value={newFoodServing}
                  onChangeText={setNewFoodServing}
                />
                <TouchableOpacity
                  style={[styles.button, styles.primaryButton]}
                  onPress={handleCreateFood}
                >
                  <Text style={styles.buttonText}>Save Food</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, { borderWidth: 1, borderColor: '#e1e8ed', backgroundColor: 'transparent' }]}
                  onPress={() => setShowCreateFood(false)}
                >
                  <Text style={{ color: '#2c3e50', fontSize: 16, fontWeight: '600' }}>Cancel</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      )}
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
    backgroundColor: '#27ae60',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#d5f4e6',
  },
  summaryContainer: {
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
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 4,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  mealTabs: {
    padding: 20,
    paddingTop: 10,
  },
  mealTab: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e1e8ed',
  },
  mealTabSelected: {
    backgroundColor: '#27ae60',
    borderColor: '#27ae60',
  },
  mealTabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2c3e50',
  },
  mealTabTextSelected: {
    color: '#ffffff',
  },
  mealContainer: {
    padding: 20,
    paddingTop: 0,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  mealTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  addButton: {
    backgroundColor: '#27ae60',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  foodEntry: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  foodInfo: {
    flex: 1,
  },
  foodName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 4,
  },
  foodServing: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  removeButton: {
    backgroundColor: '#e74c3c',
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyMeal: {
    alignItems: 'center',
    padding: 40,
    backgroundColor: '#ffffff',
    borderRadius: 12,
  },
  emptyMealText: {
    fontSize: 16,
    color: '#7f8c8d',
    marginBottom: 4,
  },
  emptyMealSubtext: {
    fontSize: 14,
    color: '#95a5a6',
  },
  addFoodModal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addFoodContent: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    width: width - 40,
    maxHeight: '80%',
  },
  addFoodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e8ed',
  },
  addFoodTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  closeButton: {
    backgroundColor: '#e74c3c',
    borderRadius: 15,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  searchInput: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    margin: 20,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e1e8ed',
  },
  foodList: {
    maxHeight: 300,
  },
  foodItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e1e8ed',
  },
  foodItemInfo: {
    flex: 1,
  },
  foodItemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 4,
  },
  foodItemDetails: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  addIcon: {
    fontSize: 24,
    color: '#27ae60',
    fontWeight: 'bold',
  },
  // Inputs and buttons for custom food form
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e1e8ed',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#2c3e50',
    marginBottom: 12,
  },
  button: {
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  primaryButton: {
    backgroundColor: '#27ae60',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});
