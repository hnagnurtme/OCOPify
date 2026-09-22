import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { fetchHealth } from '@/lib/http/health';
import { t } from '@/lib/i18n';
import { AppButton, AppScreen, AppText } from '@/shared/ui';

import { resolveHealthState } from './health';

export function StatusScreen() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  return (
    <AppScreen>
      <View style={styles.content}>
        <AppText style={styles.title} variant="title">
          {t('app.status.title')}
        </AppText>

        {query.isLoading ? (
          <AppText variant="muted">{t('app.status.checking')}</AppText>
        ) : query.isError || resolveHealthState(query.data).kind === 'unavailable' ? (
          <View style={styles.errorRow}>
            <AppText variant="error">{t('app.status.unavailable')}</AppText>
            <AppButton onPress={() => void query.refetch()} variant="outline">
              <AppText variant="body">{t('app.status.retry')}</AppText>
            </AppButton>
          </View>
        ) : (
          <AppText variant="body">{t('app.status.healthy')}</AppText>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: 24 },
  errorRow: { gap: 12, marginTop: 12 },
  title: { marginBottom: 12 },
});
