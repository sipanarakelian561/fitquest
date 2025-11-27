import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, ActivityIndicator } from 'react-native';
import { initHealthKitAndSync } from './src/health/healthKit';
import { fetchTodayHealthFromFirestore } from './src/services/healthMetrics';

export default function App() {
  const [steps, setSteps] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // iOS: talks to HealthKit + writes to Firestore
    // Android/emulator: logs and returns
    initHealthKitAndSync();

    const load = async () => {
      try {
        const data = await fetchTodayHealthFromFirestore();
        setSteps(data?.steps ?? null);
      } catch (e) {
        console.log('Error loading health metrics:', e);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome to FitQuest!</Text>
      <Text style={styles.subtitle}>Your fitness journey starts here</Text>

      <View style={{ marginTop: 24 }}>
        {loading ? (
          <ActivityIndicator />
        ) : steps !== null ? (
          <Text style={styles.stepsText}>
            Today&apos;s steps: {steps}
          </Text>
        ) : (
          <Text style={styles.stepsText}>
            No step data for today yet.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#666' },
  stepsText: { fontSize: 18, marginTop: 8 },
});
