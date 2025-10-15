import React, { useState } from 'react';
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
  const [selectedMeal, setSelectedMeal] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('breakfast');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddFood, setShowAddFood] = useState(false);

  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];

  const foodDatabase: FoodItem[] = [
    {
      id: '1',
      name: 'Chicken Breast',
      calories: 165,
      protein: 31,
      carbs: 0,
      fat: 3.6,
      category: 'protein',
      serving: '100g',
    },
    {
      id: '2',
      name: 'Brown Rice',
      calories: 111,
      protein: 2.6,
      carbs: 23,
      fat: 0.9,
      category: 'carbs',
      serving: '100g',
    },
    {
      id: '3',
      name: 'Avocado',
      calories: 160,
      protein: 2,
      carbs: 9,
      fat: 15,
      category: 'fats',
      serving: '100g',
    },
    {
      id: '4',
      name: 'Banana',
      calories: 89,
      protein: 1.1,
      carbs: 23,
      fat: 0.3,
      category: 'fruits',
      serving: '1 medium',
    },
    {
      id: '5',
      name: 'Greek Yogurt',
      calories: 59,
      protein: 10,
      carbs: 3.6,
      fat: 0.4,
      category: 'dairy',
      serving: '100g',
    },
  ];

  const todaysEntries: MealEntry[] = [
    {
      id: '1',
      food: foodDatabase[0],
      quantity: 150,
      mealType: 'breakfast',
      timestamp: new Date(),
    },
    {
      id: '2',
      food: foodDatabase[4],
      quantity: 200,
      mealType: 'breakfast',
      timestamp: new Date(),
    },
  ];

  const filteredFoods = foodDatabase.filter(food =>
    food.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getMealEntries = (mealType: string) => {
    return todaysEntries.filter(entry => entry.mealType === mealType);
  };

  const getTotalCalories = () => {
    return todaysEntries.reduce((total, entry) => {
      return total + (entry.food.calories * entry.quantity / 100);
    }, 0);
  };

  const addFoodToMeal = (food: FoodItem) => {
    Alert.alert(
      'Add Food',
      `Add ${food.name} to ${selectedMeal}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add', onPress: () => {
          // Handle adding food to meal
          Alert.alert('Success', `${food.name} added to ${selectedMeal}!`);
          setShowAddFood(false);
          setSearchQuery('');
        }},
      ]
    );
  };

  const removeFoodEntry = (entryId: string) => {
    Alert.alert(
      'Remove Food',
      'Are you sure you want to remove this food entry?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => {
          // Handle removing food entry
          Alert.alert('Success', 'Food entry removed!');
        }},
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
            </ScrollView>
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
});
