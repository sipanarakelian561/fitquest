import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  initializeAuth, 
  getReactNativePersistence 
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Your Firebase config - replace with your actual config
const firebaseConfig = {
  apiKey: "AIzaSyD37ayqhG2QYqtQ8p9u0ARb0LAxnx1xu18",
  authDomain: "fitquest-6fef1.firebaseapp.com",
  projectId: "fitquest-6fef1",
  storageBucket: "fitquest-6fef1.firebasestorage.app",
  messagingSenderId: "259270877581",
  appId: "1:259270877581:android:0c7e32eceee550bb685dc4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Auth with AsyncStorage persistence
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage)
});

// Initialize Firestore
const db = getFirestore(app);

export { auth, db };
export default app;
