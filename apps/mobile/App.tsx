import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';

import type { HealthStatus } from '@repo/shared-types';

import { resolveHealthState } from '@/features/status/health';
import { fetchHealth } from '@/lib/http/health';

export default function App(): React.JSX.Element {
  const [health, setHealth] = useState<HealthStatus>();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    void fetchHealth()
      .then((result) => {
        setHealth(result);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const state = isLoading ? { kind: 'loading' } : resolveHealthState(health);
  const message =
    state.kind === 'loading'
      ? 'Checking API status'
      : state.kind === 'healthy'
        ? 'API is healthy'
        : 'API is unavailable';

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Platform status</Text>
      <Text style={styles.message}>{message}</Text>
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: 24 },
  message: { fontSize: 18 },
  title: { fontSize: 28, fontWeight: '600', marginBottom: 12 },
});
