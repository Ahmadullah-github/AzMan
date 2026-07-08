import { StyleSheet, Text, View } from 'react-native';

import { DownloadCard } from '../components/DownloadCard';
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { colors, spacing } from '../theme';

export function DownloadsScreen() {
  const downloads = useDownloadStore((state) => state.downloads);
  const pauseDownload = useDownloadStore((state) => state.pauseDownload);
  const resumeDownload = useDownloadStore((state) => state.resumeDownload);
  const cancelDownload = useDownloadStore((state) => state.cancelDownload);
  const retryDownload = useDownloadStore((state) => state.retryDownload);
  const active = downloads.find((item) => item.status === 'downloading');
  const queue = downloads.filter((item) => item.id !== active?.id);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{faAf.tabs.downloads}</Text>
        <Text style={styles.subtitle}>یک دانلود فعال، باقی لینک‌ها در صف</Text>
      </View>

      {!downloads.length ? <EmptyState title={faAf.empty.downloads} /> : null}

      {active ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>دانلود فعلی</Text>
          <DownloadCard item={active} onPause={() => pauseDownload(active.id)} onCancel={() => cancelDownload(active.id)} />
        </View>
      ) : null}

      {queue.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>صف دانلود</Text>
          {queue.map((item) => (
            <DownloadCard
              key={item.id}
              item={item}
              compact
              onResume={() => resumeDownload(item.id)}
              onCancel={() => cancelDownload(item.id)}
              onRetry={() => retryDownload(item.id)}
            />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
