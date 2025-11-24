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
import { searchFoods as fsSearchFoods, getFoodDetails, mapDetailsToPer100g, AppFood } from '../api/fatsecret';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  setDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { getTodayHealthSummary, requestHealthPermissions } from '../services/Health';
import { useAuth } from '../contexts/AuthContext';
import { getDocs, writeBatch } from 'firebase/firestore';

const { width } = Dimensions.get('window');

const getDateKey = (d: Date) => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
  const [fatResults, setFatResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedAddFood, setSelectedAddFood] = useState<AppFood | null>(null);
  const [quantityInput, setQuantityInput] = useState<string>('100');
  const [selectedUnit, setSelectedUnit] = useState<'g' | 'oz' | 'cup'>('g');
  const [isAdding, setIsAdding] = useState(false);
  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];

  const [healthCalories, setHealthCalories] = useState(0);
  const [healthSteps, setHealthSteps] = useState(0);
  const [healthHeartRate, setHealthHeartRate] = useState<number | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);

  const [todayKey, setTodayKey] = useState(getDateKey(new Date()));

  // Advance day automatically so the tracker resets each day without app restart
  useEffect(() => {
    const interval = setInterval(() => {
      const key = getDateKey(new Date());
      setTodayKey((prev) => (prev === key ? prev : key));
    }, 60 * 1000); // check every minute
    return () => clearInterval(interval);
  }, []);

  // When the day changes, clear previous food entries from Firestore
  useEffect(() => {
    if (!user) return;
    const clearOldEntries = async () => {
      try {
        const colRef = collection(db, 'users', user.uid, 'foodEntries');
        // Delete entries older than today
        const olderQ = query(colRef, where('dateKey', '<', todayKey));
        const olderSnap = await getDocs(olderQ);
        if (!olderSnap.empty) {
          const b = writeBatch(db);
          olderSnap.forEach((d) => b.delete(d.ref));
          await b.commit();
        }
        // Delete any accidental future-dated entries
        const newerQ = query(colRef, where('dateKey', '>', todayKey));
        const newerSnap = await getDocs(newerQ);
        if (!newerSnap.empty) {
          const b2 = writeBatch(db);
          newerSnap.forEach((d) => b2.delete(d.ref));
          await b2.commit();
        }
      } catch {
        // silently ignore cleanup errors
      }
    };
    clearOldEntries();
  }, [user, todayKey]);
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
  // and keep it refreshed while this screen is mounted.
  // Ensure calories/steps never "backtrack" due to partial syncs from the watch
  // by making them monotonically non-decreasing for the current day.
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    // Reset health state when the day changes
    setHealthCalories(0);
    setHealthSteps(0);
    setHealthHeartRate(null);
    setHealthLoaded(false);

    const loadSummary = async () => {
      if (cancelled) return;
      const summary = await getTodayHealthSummary();
      if (cancelled) return;
      setHealthCalories((prev) => Math.max(prev, summary.calories));
      setHealthSteps((prev) => Math.max(prev, summary.steps));
      setHealthHeartRate(summary.heartRateAvg);
      setHealthLoaded(true);
    };

    (async () => {
      const granted = await requestHealthPermissions();
      if (!granted) {
        setHealthLoaded(true);
        return;
      }
      await loadSummary();
      // Refresh roughly every 30 seconds while on this screen
      interval = setInterval(loadSummary, 30 * 1000);
    })();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [todayKey]);
  // Debounced FatSecret search
  useEffect(() => {
    if (!showAddFood) return;
    if (!searchQuery || searchQuery.trim().length < 2) {
      setFatResults([]);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        setIsSearching(true);
        setSearchError(null);
        const results = await fsSearchFoods(searchQuery.trim(), 1, 20);
        if (!cancelled) setFatResults(results);
      } catch (e: any) {
        const msg = e?.message ? String(e.message) : 'Search failed. Try again.';
        if (!cancelled) {
          setSearchError(msg);
          setFatResults([]);
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchQuery, showAddFood]);

  const filteredFoods = foods.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getMealEntries = (mealType) => entries.filter((e) => e.mealType === mealType);

  const getTotalCalories = () =>
    entries.reduce((t, e) => t + (e.foodCalories * e.quantity) / 100, 0);

  const getNetCalories = () => getTotalCalories() - healthCalories;

  const addFoodToMeal = async (food, quantity: number) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'foodEntries'), {
        mealType: selectedMeal,
        quantity,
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
      setSelectedAddFood(null);
      setQuantityInput('100');
      setSelectedUnit('g');
    } catch (e) {
      Alert.alert('Error', 'Failed to add food');
    }
  };

  const saveFoodForReuse = async (food: AppFood) => {
    if (!user) return;
    const id = `fs_${food.id}`;
    await setDoc(doc(db, 'users', user.uid, 'foods', id), {
      name: food.name,
      unitGrams: food.unitGrams || null,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      category: food.category,
      serving: food.serving,
      source: 'fatsecret',
      sourceId: food.id,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  };

  const addFromFatSecret = async (foodId: string) => {
    try {
      setIsSearching(true);
      const details = await getFoodDetails(foodId);
      const mapped: AppFood | null = mapDetailsToPer100g(details);
      if (!mapped) {
        Alert.alert('Unavailable', 'Could not determine per-100g nutrition for this item.');
        return;
      }
      await saveFoodForReuse(mapped);
      setSelectedAddFood(mapped);
      setQuantityInput('100');
      setSelectedUnit('g');
    } catch (e) {
      Alert.alert('Error', 'Failed to fetch food details');
    } finally {
      setIsSearching(false);
    }
  };

  const onSelectLocalFood = (food) => {
    // Local saved foods already have per-100g macros
    const mapped: AppFood = {
      id: food.id,
      name: food.name,
      unitGrams: food.unitGrams || undefined,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      category: food.category || 'food',
      serving: food.serving || '100 g',
    };
    setSelectedAddFood(mapped);
    setQuantityInput('100');
    setSelectedUnit('g');
  };

  const onConfirmAdd = async () => {
    if (!selectedAddFood) return;
    const qtyNum = Number(quantityInput) || 0;
    const unitGrams = selectedAddFood.unitGrams || {};
    const grams =
      selectedUnit === 'g'
        ? qtyNum
        : selectedUnit === 'oz'
        ? qtyNum * (unitGrams.oz || 28.3495)
        : qtyNum * (unitGrams.cup || 0);
    const qty = Math.max(1, Math.min(2000, Math.round(grams)));
    try {
      setIsAdding(true);
      await addFoodToMeal(selectedAddFood, qty);
    } finally {
      setIsAdding(false);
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

            {searchQuery.trim().length >= 2 && (
              <View style={{ paddingHorizontal: 20, marginBottom: 6 }}>
                {isSearching ? (
                  <Text style={{ color: palette.textSecondary }}>Searching…</Text>
                ) : searchError ? (
                  <Text style={{ color: '#ff6b6b' }}>{searchError}</Text>
                ) : fatResults.length === 0 ? (
                  <Text style={{ color: palette.textSecondary }}>No results found</Text>
                ) : null}
              </View>
            )}

            {/* Autocomplete suggestions (top 6) */}
            {searchQuery.trim().length >= 2 && fatResults.length > 0 && !selectedAddFood && (
              <View style={styles.autocompleteContainer}>
                {fatResults.slice(0, 6).map((item) => (
                  <TouchableOpacity
                    key={`ac_${item.food_id}`}
                    style={styles.autocompleteItem}
                    onPress={() => {
                      setSearchQuery(item.food_name);
                      addFromFatSecret(item.food_id);
                    }}
                    disabled={isSearching}
                  >
                    <Text style={styles.autocompleteText} numberOfLines={1}>
                      {item.food_name}
                      {item.brand_name ? ` • ${item.brand_name}` : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <ScrollView style={styles.foodList}>
              {/* Remote results when searching, else show user's saved foods */}
              {searchQuery.trim().length >= 2 ? (
                <View>
                  {isSearching && (
                    <Text style={{ color: palette.textSecondary, paddingHorizontal: 20, paddingBottom: 8 }}>Searching…</Text>
                  )}
                  {searchError && (
                    <Text style={{ color: '#ff6b6b', paddingHorizontal: 20, paddingBottom: 8 }}>{searchError}</Text>
                  )}
                  {fatResults.map((item) => (
                    <TouchableOpacity
                      key={item.food_id}
                      style={styles.foodItem}
                      onPress={() => addFromFatSecret(item.food_id)}
                      disabled={isSearching}
                    >
                      <View style={styles.foodItemInfo}>
                        <Text style={styles.foodItemName}>{item.food_name}</Text>
                        <Text style={styles.foodItemDetails}>
                          {(item.brand_name || item.food_type || 'Food')}{item.food_description ? ` • ${item.food_description}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.addIcon}>+</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                filteredFoods.map((food) => (
                  <TouchableOpacity
                    key={food.id}
                    style={styles.foodItem}
                    onPress={() => onSelectLocalFood(food)}
                  >
                    <View style={styles.foodItemInfo}>
                      <Text style={styles.foodItemName}>{food.name}</Text>
                      <Text style={styles.foodItemDetails}>
                        {food.calories} cal • {food.protein}g protein • {food.serving}
                      </Text>
                    </View>
                    <Text style={styles.addIcon}>+</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>

            {selectedAddFood && (
              <View style={styles.quantityContainer}>
                <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
                  <Text style={{ color: palette.textPrimary, fontWeight: '600', marginBottom: 8 }}>
                    {selectedAddFood.name}
                  </Text>
                </View>
                {/* Unit selector */}
                <View style={{ flexDirection: 'row', paddingHorizontal: 20, marginBottom: 8 }}>
                  {(['g', 'oz', 'cup'] as const).map((u) => {
                    const enabled = u === 'g' || (selectedAddFood.unitGrams && ((u === 'oz' && selectedAddFood.unitGrams.oz) || (u === 'cup' && selectedAddFood.unitGrams.cup)));
                    return (
                      <TouchableOpacity
                        key={u}
                        onPress={() => enabled && setSelectedUnit(u)}
                        style={[styles.unitChip, selectedUnit === u && styles.unitChipSelected, !enabled && styles.unitChipDisabled]}
                        disabled={!enabled}
                      >
                        <Text style={[styles.unitChipText, selectedUnit === u && styles.unitChipTextSelected, !enabled && styles.unitChipTextDisabled]}>
                          {u.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.quantityRow}>
                  <Text style={{ color: palette.textSecondary, marginRight: 8 }}>Quantity ({selectedUnit})</Text>
                  <View style={styles.quantityInputWrap}>
                    <TouchableOpacity
                      onPress={() => {
                        const v = Number(quantityInput) || 0;
                        const delta = selectedUnit === 'g' ? 25 : selectedUnit === 'oz' ? 1 : 0.5;
                        const next = Math.max(delta, v - delta);
                        setQuantityInput(String(next));
                      }}
                      style={styles.qtyButton}
                    >
                      <Text style={styles.qtyButtonText}>{selectedUnit === 'g' ? '-25' : selectedUnit === 'oz' ? '-1' : '-0.5'}</Text>
                    </TouchableOpacity>
                    <TextInput
                      style={styles.quantityInput}
                      value={quantityInput}
                      onChangeText={setQuantityInput}
                      keyboardType="numeric"
                      placeholder={selectedUnit === 'g' ? '100' : selectedUnit === 'oz' ? '1' : '1'}
                      placeholderTextColor={palette.textSecondary}
                    />
                    <TouchableOpacity
                      onPress={() => {
                        const v = Number(quantityInput) || 0;
                        const delta = selectedUnit === 'g' ? 25 : selectedUnit === 'oz' ? 1 : 0.5;
                        const next = v + delta;
                        setQuantityInput(String(next));
                      }}
                      style={styles.qtyButton}
                    >
                      <Text style={styles.qtyButtonText}>{selectedUnit === 'g' ? '+25' : selectedUnit === 'oz' ? '+1' : '+0.5'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <View style={styles.presetsRow}>
                  {(selectedUnit === 'g' ? [50, 100, 150, 200] : selectedUnit === 'oz' ? [1, 2, 3, 4] : [0.5, 1, 1.5, 2]).map((v) => (
                    <TouchableOpacity key={String(v)} onPress={() => setQuantityInput(String(v))} style={styles.presetChip}>
                      <Text style={styles.presetChipText}>{v}{selectedUnit}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {/* Macro preview */}
                <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
                  {(() => {
                    const qtyNum = Number(quantityInput) || 0;
                    const unitGrams = selectedAddFood.unitGrams || {};
                    const grams =
                      selectedUnit === 'g'
                        ? qtyNum
                        : selectedUnit === 'oz'
                        ? qtyNum * (unitGrams.oz || 28.3495)
                        : qtyNum * (unitGrams.cup || 0);
                    const cal = Math.round((selectedAddFood.calories * grams) / 100);
                    const pro = Math.round((selectedAddFood.protein * grams) / 100 * 10) / 10;
                    const carb = Math.round((selectedAddFood.carbs * grams) / 100 * 10) / 10;
                    const fat = Math.round((selectedAddFood.fat * grams) / 100 * 10) / 10;
                    return (
                      <Text style={{ color: palette.textSecondary }}>
                        ≈ {cal} cal • {pro}g protein • {carb}g carbs • {fat}g fat
                      </Text>
                    );
                  })()}
                </View>
                <View style={{ padding: 20, paddingTop: 12 }}>
                  <TouchableOpacity disabled={isAdding} onPress={onConfirmAdd} style={styles.addPrimaryButton}>
                    <Text style={styles.addPrimaryButtonText}>{isAdding ? 'Adding…' : 'Add to meal'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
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
    // Positive margin so the calorie summary card sits below the header
    // instead of overlapping it or other containers.
    marginTop: 16,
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
  autocompleteContainer: {
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    marginHorizontal: 20,
    marginTop: -8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  autocompleteItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  autocompleteText: {
    color: palette.textSecondary,
    fontSize: 14,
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
  quantityContainer: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    marginTop: 8,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  quantityInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
  },
  quantityInput: {
    color: palette.textPrimary,
    minWidth: 70,
    paddingVertical: 8,
    paddingHorizontal: 12,
    textAlign: 'center',
  },
  qtyButton: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  qtyButtonText: {
    color: palette.primary,
    fontWeight: '700',
  },
  presetsRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  presetChip: {
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
  },
  presetChipText: { color: palette.textSecondary },
  addPrimaryButton: {
    backgroundColor: palette.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  addPrimaryButtonText: {
    color: palette.textPrimary,
    fontWeight: '700',
    fontSize: 16,
  },
  unitChip: {
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
  },
  unitChipSelected: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  unitChipDisabled: {
    opacity: 0.5,
  },
  unitChipText: { color: palette.textSecondary },
  unitChipTextSelected: { color: palette.textPrimary, fontWeight: '700' },
  unitChipTextDisabled: { color: palette.textSecondary },
});
