import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { User, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import * as Notifications from 'expo-notifications';
import { auth, db } from '../config/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  profileCreated: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfileStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileCreated, setProfileCreated] = useState(false);

  const registerPushForUser = async (u: User) => {
    try {
      if (Platform.OS === 'web') return;

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return;

      const token = (await Notifications.getExpoPushTokenAsync()).data;
      if (!token) return;

      await setDoc(
        doc(db, 'users', u.uid),
        { expoPushToken: token },
        { merge: true }
      );
    } catch (err) {
      console.warn('Failed to register push notifications token', err);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log('Auth state changed:', user ? 'User logged in' : 'User logged out');
      setUser(user);
      
      if (user) {
        // Check if user has a profile in Firestore
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          const hasProfile = userDoc.exists();
          console.log('Profile check result:', hasProfile);
          setProfileCreated(hasProfile);
          // Request push notification permission and save Expo token
          registerPushForUser(user);
        } catch (error) {
          console.error('Error checking profile:', error);
          setProfileCreated(false);
        }
      } else {
        setProfileCreated(false);
      }
      
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // Periodically check and update push token (tokens can change after app reinstall/update)
  useEffect(() => {
    if (!user || Platform.OS === 'web') return;

    // Check token on mount and periodically
    const checkAndUpdateToken = async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') return;

        const currentToken = (await Notifications.getExpoPushTokenAsync()).data;
        if (!currentToken) return;

        // Get stored token from Firebase
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        const storedToken = userDoc.data()?.expoPushToken;

        // Update if token changed or doesn't exist
        if (storedToken !== currentToken) {
          console.log('[PushToken] Token changed or missing, updating Firebase');
          console.log('[PushToken] Old token:', storedToken);
          console.log('[PushToken] New token:', currentToken);
          await setDoc(
            doc(db, 'users', user.uid),
            { expoPushToken: currentToken },
            { merge: true }
          );
          console.log('[PushToken] Successfully updated token in Firebase');
        } else {
          console.log('[PushToken] Token is up to date');
        }
      } catch (error) {
        console.warn('[PushToken] Failed to check/update token:', error);
      }
    };

    // Check immediately
    checkAndUpdateToken();

    // Check periodically (every 24 hours) in case token changes
    const interval = setInterval(checkAndUpdateToken, 24 * 60 * 60 * 1000);

    return () => clearInterval(interval);
  }, [user]);

  const signIn = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw error;
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw error;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      throw error;
    }
  };

  const refreshProfileStatus = async () => {
    if (user) {
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        setProfileCreated(userDoc.exists());
      } catch (error) {
        console.error('Error checking profile:', error);
        setProfileCreated(false);
      }
    }
  };

  const value = {
    user,
    loading,
    profileCreated,
    signIn,
    signUp,
    logout,
    refreshProfileStatus,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
