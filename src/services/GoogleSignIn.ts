import {
  GoogleSignin,
  statusCodes,
  isErrorWithCode,
  isSuccessResponse,
} from '@react-native-google-signin/google-signin';
import { auth } from '../config/firebase';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

// Configure Google Sign-In
GoogleSignin.configure({
  webClientId: '259270877581-10m2a9leo2k7idmi1nen4pq4ah9f2c0a.apps.googleusercontent.com', // Replace with your actual web client ID
  iosClientId: '259270877581-m58q5h8t469e95605im6q26a6iohhv1l.apps.googleusercontent.com',
  offlineAccess: true,
  forceCodeForRefreshToken: true,
  scopes: ['profile', 'email'],
});

export const signInWithGoogle = async () => {
  try {
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    
    if (isSuccessResponse(response)) {
      // Extract idToken from the response data
      const idToken = response.data?.idToken;
      
      if (!idToken) {
        console.error('Google Sign-In Response:', response);
        throw new Error('Google Sign-In failed: No idToken returned.');
      }

      // Create a Google credential with the token
      const googleCredential = GoogleAuthProvider.credential(idToken);
      
      // Sign-in the user with the credential
      const userCredential = await signInWithCredential(auth, googleCredential);
      
      return userCredential.user;
    } else {
      // Sign in was cancelled by user
      throw new Error('Sign-in was cancelled by user.');
    }
  } catch (error) {
    console.error('Google Sign-In Error:', error);
    
    if (isErrorWithCode(error)) {
      switch (error.code) {
        case statusCodes.IN_PROGRESS:
          // Operation (eg. sign in) already in progress
          throw new Error('Sign-in is already in progress.');
        case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
          // Android only, play services not available or outdated
          throw new Error('Google Play Services not available. Please update Google Play Services.');
        default:
          // Some other error happened
          throw new Error('Google Sign-In failed: ' + error.message);
      }
    } else {
      // An error that's not related to Google Sign-In occurred
      throw error;
    }
  }
};

export const signOutGoogle = async () => {
  try {
    await GoogleSignin.signOut();
  } catch (error) {
    console.error('Google Sign-Out Error:', error);
    throw error;
  }
};