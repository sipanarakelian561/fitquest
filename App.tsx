import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import AuthNavigator from './src/navigation/AuthNavigator';
import AppNavigator from './src/navigation/AppNavigator';
import ProfileNavigator from './src/navigation/ProfileNavigator';
import { requestHealthPermissions } from './src/services/Health';
import { registerBackgroundTasks } from './src/services/BackgroundTasks';

// Ensure local notifications from quests behave nicely (show alert only).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    // For newer expo-notifications types, include banner/list flags (iOS)
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function AppContent() {
  const { user, loading, profileCreated } = useAuth();

  console.log('App render - user:', !!user, 'profileCreated:', profileCreated, 'loading:', loading);

  // When a user logs in, proactively request Health permissions on iOS.
  useEffect(() => {
    if (!user) return;
    requestHealthPermissions().catch(() => {});
  }, [user]);

  if (loading) {
    return null; // You can add a loading screen here
  }

  return (
    <NavigationContainer>
      {user ? (
        profileCreated ? <AppNavigator /> : <ProfileNavigator />
      ) : (
        <AuthNavigator />
      )}
    </NavigationContainer>
  );
}

export default function App() {
  useEffect(() => {
    // Register iOS background tasks (no-ops) so identifiers are valid at runtime
    registerBackgroundTasks().catch(() => {});
  }, []);
  return (
    <AuthProvider>
      <StatusBar style="auto" />
      <AppContent />
    </AuthProvider>
  );
}
