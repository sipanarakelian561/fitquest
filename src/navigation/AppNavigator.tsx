// @ts-nocheck
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { Ionicons } from '@expo/vector-icons';
import TopHUD from '../components/TopHud';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import HomeScreen from '../screens/HomeScreen';
import InventoryScreen from '../screens/InventoryScreen';
import BattleScreen from '../screens/BattleScreen';
import MissionsScreen from '../screens/MissionsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import FoodScreen from '../screens/FoodScreen';
import WorkoutsScreen from '../screens/WorkoutsScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

const palette = {
  background: '#0a1543',
  surface: '#132a73',
  border: '#19327f',
  primary: '#1b45d7',
  highlight: '#021fa0',
  textPrimary: '#ffffff',
  textSecondary: '#b0c4ff',
};

function MainTabNavigator() {
  return (
    <View style={{ flex: 1, backgroundColor: palette.background, paddingBottom: 26 }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ focused, color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap;

            if (route.name === 'Home') {
              iconName = focused ? 'home' : 'home-outline';
            } else if (route.name === 'Inventory') {
              iconName = focused ? 'bag' : 'bag-outline';
            } else if (route.name === 'Battle') {
              iconName = focused ? 'flash' : 'flash-outline';
            } else if (route.name === 'Missions') {
              iconName = focused ? 'flag' : 'flag-outline';
            } else if (route.name === 'Profile') {
              iconName = focused ? 'person' : 'person-outline';
            } else if (route.name === 'Food') {
              iconName = focused ? 'restaurant' : 'restaurant-outline';
            } else if (route.name === 'Workouts') {
              iconName = focused ? 'fitness' : 'fitness-outline';
            } else {
              iconName = 'help-outline';
            }

            return <Ionicons name={iconName} size={size} color={color} />;
          },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textSecondary,
          tabBarStyle: {
            backgroundColor: palette.background,
            borderTopWidth: 1,
            borderTopColor: palette.border,
            paddingBottom: 5,
            paddingTop: 5,
            height: 60,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '500',
          },
          headerShown: false,
        })}
      >
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{ tabBarLabel: 'Home' }}
        />
        <Tab.Screen
          name="Workouts"
          component={WorkoutsScreen}
          options={{ tabBarLabel: 'Workouts' }}
        />
        <Tab.Screen
          name="Food"
          component={FoodScreen}
          options={{ tabBarLabel: 'Food' }}
        />
        <Tab.Screen
          name="Missions"
          component={MissionsScreen}
          options={{ tabBarLabel: 'Missions' }}
        />
        <Tab.Screen
          name="Battle"
          component={BattleScreen}
          options={{ tabBarLabel: 'Battle' }}
        />
        <Tab.Screen
          name="Inventory"
          component={InventoryScreen}
          options={{ tabBarLabel: 'Inventory' }}
        />
      </Tab.Navigator>
    </View>
  );
}

export default function AppNavigator() {
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: palette.background }}
      // Use safe area on bottom/left/right so tabs & content (and gap under the tab bar)
      // share the same surface color and aren't cut off
      edges={['bottom', 'left', 'right']}
    >
      <TopHUD />
      <View style={{ flex: 1 }}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
          }}
        >
          <Stack.Screen name="MainTabs" component={MainTabNavigator} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
        </Stack.Navigator>
      </View>
    </SafeAreaView>
  );
}
