import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { DownloadCard } from '../components/DownloadCard';
import { EmptyState } from '../components/EmptyState';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { colors, radius, spacing } from '../theme';

export function HistoryScreen() {
  const [query, setQuery] = useState('');
  const history = useDownloadStore((state) => state.history);
  const retryDownload = useDownloadStore((state) => state.retryDownload);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
      return history;
    }

    return history.filter((item) => item.fileName.toLowerCase().includes(normalized) || item.url.toLowerCase().includes(normalized));
  }, [history, query]);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{faAf.tabs.history}</Text>
        <TextInput
          onChangeText={setQuery}
          placeholder="جستجو در تاریخچه"
          placeholderTextColor={colors.muted}
          style={styles.search}
          textAlign="right"
          value={query}
        />
      </View>

      {!filtered.length ? <EmptyState title={history.length ? 'نتیجه‌ای پیدا نشد.' : faAf.empty.history} /> : null}

      {filtered.map((item) => (
        <DownloadCard key={item.id} item={item} compact onRetry={() => retryDownload(item.id)} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  search: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontFamily: 'sans-serif',
    fontSize: 15,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    writingDirection: 'rtl',
  },
});
