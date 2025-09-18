import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { Platform } from 'react-native';

// Firebase configuration for FitQuest mobile app
// Different configs for iOS and Android platforms
const getFirebaseConfig = () => {
  if (Platform.OS === 'ios') {
    return {
      apiKey: "AIzaSyDi0vsMA9ZjpldSLeNRxbGGi01_q8u9Y08", // iOS API Key
      authDomain: "fitquest-6fef1.firebaseapp.com",
      projectId: "fitquest-6fef1",
      storageBucket: "fitquest-6fef1.firebasestorage.app",
      messagingSenderId: "259270877581",
      appId: "1:259270877581:ios:9ff23c4cb8b00051685dc4", // iOS App ID
    };
  } else {
    // Android configuration
    return {
      apiKey: "AIzaSyD37ayqhG2QYqtQ8p9u0ARb0LAxnx1xu18", // Android API Key
      authDomain: "fitquest-6fef1.firebaseapp.com",
      projectId: "fitquest-6fef1",
      storageBucket: "fitquest-6fef1.firebasestorage.app",
      messagingSenderId: "259270877581",
      appId: "1:259270877581:android:0c7e32eceee550bb685dc4", // Android App ID
    };
  }
};

const firebaseConfig = getFirebaseConfig();

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;
