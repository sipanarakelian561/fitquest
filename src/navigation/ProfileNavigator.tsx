// @ts-nocheck
import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import ProfileCreationScreen from '../screens/ProfileCreationScreen';

const Stack = createStackNavigator();

export default function ProfileNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="ProfileCreation"
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="ProfileCreation" component={ProfileCreationScreen} />
    </Stack.Navigator>
  );
}
