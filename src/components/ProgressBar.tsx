import { DimensionValue, StyleSheet, View } from 'react-native';

import { colors, radius } from '../theme';

type ProgressBarProps = {
  progress: number;
};

export function ProgressBar({ progress }: ProgressBarProps) {
  const width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` as DimensionValue;

  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.track,
    borderRadius: radius.sm,
    height: 8,
    overflow: 'hidden',
  },
  fill: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    height: '100%',
  },
});
