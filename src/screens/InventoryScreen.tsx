import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  TextInput,
} from 'react-native';
import { addDoc, collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';

const { width } = Dimensions.get('window');

interface InventoryScreenProps {
  navigation: any;
}

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  quantity: number;
  description: string;
  equipped?: boolean;
}

export default function InventoryScreen({ navigation }: InventoryScreenProps) {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);

  const categories = ['all', 'equipment', 'consumables', 'achievements', 'special'];

  useEffect(() => {
    if (!user) {
      setInventoryItems([]);
      return;
    }
    const ref = collection(db, 'users', user.uid, 'inventory');
    const unsubscribe = onSnapshot(ref, (snapshot) => {
      const list: InventoryItem[] = [];
      snapshot.forEach((docSnap) => {
        const data: any = docSnap.data();
        list.push({
          id: docSnap.id,
          name: data.name ?? 'Unknown Item',
          category: data.category ?? 'consumables',
          rarity: (data.rarity ?? 'common') as InventoryItem['rarity'],
          quantity: Number(data.quantity ?? 1),
          description: data.description ?? '',
          equipped: Boolean(data.equipped),
        });
      });
      setInventoryItems(list);
    });
    return unsubscribe;
  }, [user]);

  // Seed default workout-related items if none exist
  useEffect(() => {
    if (!user) return;
    if (inventoryItems.length > 0) return;
    const defaults: Omit<InventoryItem, 'id'>[] = [
      { name: 'Water Bottle', category: 'consumables', rarity: 'common', quantity: 1, description: 'Stay hydrated during workouts', equipped: false },
      { name: 'Dumbbells', category: 'equipment', rarity: 'rare', quantity: 1, description: 'Strength training accessory', equipped: false },
      { name: 'Weight Plates', category: 'equipment', rarity: 'rare', quantity: 2, description: 'Adjustable weights for bars', equipped: false },
      { name: 'Yoga Mat', category: 'equipment', rarity: 'common', quantity: 1, description: 'Comfort and grip for floor exercises', equipped: false },
      { name: 'Resistance Bands', category: 'equipment', rarity: 'common', quantity: 3, description: 'Versatile resistance training', equipped: false },
    ];
    defaults.forEach(async (it) => {
      const id = `${it.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'inventory', id), it, { merge: true });
      } catch {}
    });
  }, [user, inventoryItems.length]);

  const toggleEquip = async (item: InventoryItem) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'inventory', item.id), { equipped: !item.equipped });
    } catch {}
  };

  const useItem = async (item: InventoryItem) => {
    if (!user) return;
    // Only implement hydration use for water bottle
    const nameLower = item.name.toLowerCase();
    const isWater = nameLower.includes('water');
    try {
      await addDoc(collection(db, 'users', user.uid, 'activity'), {
        type: isWater ? 'hydration' : 'item_use',
        title: isWater ? 'Drank Water' : 'Used Item',
        description: item.name,
        createdAt: serverTimestamp(),
      });
    } catch {}
    if (isWater) {
      // Increment daily hydration mission
      try {
        const missionRef = doc(db, 'users', user.uid, 'missions', 'daily-hydration');
        const snap = await getDoc(missionRef);
        if (snap.exists()) {
          const data: any = snap.data();
          const current = Number(data.progress ?? 0);
          const target = Number(data.target ?? 8);
          const next = current + 1;
          await updateDoc(missionRef, {
            progress: next,
            completed: next >= target,
          });
        }
      } catch {}
    }
  };

  const getRarityColor = (rarity: string) => {
    switch (rarity) {
      case 'common': return '#95a5a6';
      case 'rare': return '#3498db';
      case 'epic': return '#9b59b6';
      case 'legendary': return '#f39c12';
      default: return '#95a5a6';
    }
  };

  const filteredItems = inventoryItems.filter(item => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Inventory</Text>
        <Text style={styles.subtitle}>Manage your fitness items and equipment</Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search items..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Category Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryContainer}>
        {categories.map((category) => (
          <TouchableOpacity
            key={category}
            style={[
              styles.categoryButton,
              selectedCategory === category && styles.categoryButtonSelected,
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text
              style={[
                styles.categoryButtonText,
                selectedCategory === category && styles.categoryButtonTextSelected,
              ]}
            >
              {category.charAt(0).toUpperCase() + category.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Inventory Grid */}
      <View style={styles.inventoryGrid}>
        {filteredItems.map((item) => (
          <View key={item.id} style={styles.itemCard}>
            <View style={styles.itemHeader}>
              <Text style={styles.itemName}>{item.name}</Text>
              <View style={[styles.rarityBadge, { backgroundColor: getRarityColor(item.rarity) }]}>
                <Text style={styles.rarityText}>{item.rarity.toUpperCase()}</Text>
              </View>
            </View>
            
            <Text style={styles.itemDescription}>{item.description}</Text>
            
            <View style={styles.itemFooter}>
              <Text style={styles.itemCategory}>{item.category}{item.equipped ? ' • equipped' : ''}</Text>
              <Text style={styles.itemQuantity}>x{item.quantity}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <TouchableOpacity onPress={() => toggleEquip(item)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#3498db' }}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>{item.equipped ? 'Unequip' : 'Equip'}</Text>
              </TouchableOpacity>
              {item.category === 'consumables' && item.name.toLowerCase().includes('water') && (
                <TouchableOpacity onPress={() => useItem(item)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#27ae60' }}>
                  <Text style={{ color: '#fff', fontWeight: '600' }}>Drink</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}
      </View>

      {filteredItems.length === 0 && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>No items found</Text>
          <Text style={styles.emptyStateSubtext}>Try adjusting your search or filter</Text>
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
    backgroundColor: '#2c3e50',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#bdc3c7',
  },
  searchContainer: {
    padding: 20,
    paddingBottom: 10,
  },
  searchInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e1e8ed',
  },
  categoryContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  categoryButton: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e1e8ed',
  },
  categoryButtonSelected: {
    backgroundColor: '#3498db',
    borderColor: '#3498db',
  },
  categoryButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#2c3e50',
  },
  categoryButtonTextSelected: {
    color: '#ffffff',
  },
  inventoryGrid: {
    padding: 20,
    paddingTop: 0,
  },
  itemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    flex: 1,
  },
  rarityBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  rarityText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  itemDescription: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 12,
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemCategory: {
    fontSize: 12,
    color: '#95a5a6',
    textTransform: 'capitalize',
  },
  itemQuantity: {
    fontSize: 14,
    fontWeight: '600',
    color: '#3498db',
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#7f8c8d',
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#95a5a6',
  },
});
