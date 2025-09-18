import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auth, db } from './firebase.config';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to FitQuest!</Text>
      <Text style={styles.subtitle}>Your fitness journey starts here</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
  },
});
