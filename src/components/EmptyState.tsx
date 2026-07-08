import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '../theme';

type EmptyStateProps = {
  title: string;
};

export function EmptyState({ title }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.icon}>□</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  icon: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 30,
  },
  title: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
