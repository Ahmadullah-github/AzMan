import { StyleSheet, Text, View } from 'react-native';

import { faAf } from '../locales/faAf';
import { colors, spacing } from '../theme';
import { DownloadItem } from '../types/download';
import { formatBytes, formatDate, formatPercent, formatSpeed } from '../utils/format';
import { ActionButton } from './ActionButton';
import { GlassCard } from './GlassCard';
import { ProgressBar } from './ProgressBar';

type DownloadCardProps = {
  item: DownloadItem;
  compact?: boolean;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  onOpen?: () => void;
  onShare?: () => void;
};

export function DownloadCard({
  item,
  compact = false,
  onPause,
  onResume,
  onRetry,
  onOpen,
  onShare,
}: DownloadCardProps) {
  const showProgress = item.status === 'downloading' || item.status === 'paused' || item.status === 'queued';

  return (
    <GlassCard style={compact ? styles.compactCard : undefined}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text numberOfLines={1} style={styles.fileName}>
            {item.fileName}
          </Text>
          <Text style={styles.meta}>
            {faAf.status[item.status]} · {faAf.categories[item.category]} · {item.quality.label}
          </Text>
        </View>
        <Text style={styles.percent}>{formatPercent(item.progress)}</Text>
      </View>

      {showProgress ? <ProgressBar progress={item.progress} /> : null}

      <View style={styles.metrics}>
        <Text style={styles.metric}>{formatBytes(item.downloadedBytes)} / {formatBytes(item.totalBytes)}</Text>
        <Text style={styles.metric}>{item.speedBytesPerSecond > 0 ? formatSpeed(item.speedBytesPerSecond) : formatDate(item.updatedAt)}</Text>
      </View>

      <View style={styles.actions}>
        {item.status === 'downloading' && onPause ? (
          <ActionButton label={faAf.actions.pause} icon="Ⅱ" onPress={onPause} variant="secondary" style={styles.action} />
        ) : null}
        {(item.status === 'paused' || item.status === 'queued') && onResume ? (
          <ActionButton label={faAf.actions.resume} icon="▶" onPress={onResume} variant="primary" style={styles.action} />
        ) : null}
        {item.status === 'failed' && onRetry ? (
          <ActionButton label={faAf.actions.retry} icon="↻" onPress={onRetry} variant="secondary" style={styles.action} />
        ) : null}
        {item.status === 'completed' && onOpen ? (
          <ActionButton label={faAf.actions.open} icon="↗" onPress={onOpen} variant="secondary" style={styles.action} />
        ) : null}
        {item.status === 'completed' && onShare ? (
          <ActionButton label={faAf.actions.share} icon="↗" onPress={onShare} variant="ghost" style={styles.action} />
        ) : null}
      </View>

      {item.error ? <Text style={styles.error}>{item.error}</Text> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  compactCard: {
    padding: spacing.md,
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row-reverse',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  titleBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  fileName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  meta: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  percent: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '900',
  },
  metrics: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  metric: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  action: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    marginTop: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
