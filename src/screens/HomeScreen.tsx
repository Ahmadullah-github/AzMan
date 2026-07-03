import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { GlassCard } from '../components/GlassCard';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { colors, radius, spacing } from '../theme';
import { MediaQuality } from '../types/download';
import { formatBytes } from '../utils/format';
import { analyzeUrl } from '../utils/url';

export function HomeScreen() {
  const urlInput = useDownloadStore((state) => state.urlInput);
  const selectedQuality = useDownloadStore((state) => state.selectedQuality);
  const setUrlInput = useDownloadStore((state) => state.setUrlInput);
  const setSelectedQuality = useDownloadStore((state) => state.setSelectedQuality);
  const addDownload = useDownloadStore((state) => state.addDownload);
  const ensureDownloadFolder = useDownloadStore((state) => state.ensureDownloadFolder);
  const lastError = useDownloadStore((state) => state.lastError);
  const analysis = useMemo(() => analyzeUrl(urlInput), [urlInput]);

  useEffect(() => {
    if (analysis.qualities.length && !analysis.qualities.find((quality) => quality.id === selectedQuality?.id)) {
      setSelectedQuality(analysis.qualities[0]);
    }
  }, [analysis.qualities, selectedQuality?.id, setSelectedQuality]);

  async function handlePaste() {
    const value = await Clipboard.getStringAsync();
    setUrlInput(value.trim());
  }

  async function handleDownload() {
    if (!analysis.isValid) {
      Alert.alert(faAf.home.analysis, analysis.error ?? faAf.home.invalid);
      return;
    }

    const hasFolder = await ensureDownloadFolder();

    if (!hasFolder) {
      Alert.alert(faAf.settings.folder, 'برای شروع دانلود یک پوشه ذخیره‌سازی انتخاب کنید.');
      return;
    }

    const ok = addDownload(urlInput, selectedQuality);

    if (!ok) {
      Alert.alert(faAf.home.analysis, lastError ?? faAf.home.invalid);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={styles.logo}>{faAf.appName}</Text>
        <Text style={styles.subtitle}>{faAf.appSubtitle}</Text>
      </View>

      <GlassCard>
        <Text style={styles.label}>{faAf.home.analysis}</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onChangeText={setUrlInput}
          placeholder={faAf.home.urlPlaceholder}
          placeholderTextColor={colors.muted}
          style={styles.input}
          textAlign="right"
          value={urlInput}
        />

        <View style={styles.buttonRow}>
          <ActionButton label={faAf.actions.paste} icon="⌁" onPress={handlePaste} variant="secondary" style={styles.rowButton} />
          <ActionButton
            label={faAf.actions.download}
            icon="↓"
            onPress={handleDownload}
            disabled={!analysis.isValid}
            style={styles.rowButton}
          />
        </View>
      </GlassCard>

      <GlassCard>
        <View style={styles.analysisHeader}>
          <Text style={[styles.badge, analysis.isValid ? styles.goodBadge : styles.badBadge]}>
            {analysis.isValid ? faAf.home.ready : faAf.home.invalid}
          </Text>
          <Text style={styles.sectionTitle}>{faAf.home.quality}</Text>
        </View>

        {analysis.isValid ? (
          <>
            <Text style={styles.fileName}>{analysis.fileName}</Text>
            <Text style={styles.meta}>
              {faAf.source[analysis.sourceType]} · {faAf.categories[analysis.category]}
            </Text>
            <View style={styles.qualityRow}>
              {analysis.qualities.map((quality) => (
                <QualityChip
                  key={quality.id}
                  quality={quality}
                  selected={selectedQuality?.id === quality.id}
                  onPress={() => setSelectedQuality(quality)}
                />
              ))}
            </View>
          </>
        ) : (
          <Text style={styles.helpText}>{analysis.error ?? faAf.home.invalid}</Text>
        )}
      </GlassCard>

      <View style={styles.privacyStrip}>
        <Text style={styles.privacyText}>{faAf.home.privacy}</Text>
      </View>
    </Screen>
  );
}

function QualityChip({
  quality,
  selected,
  onPress,
}: {
  quality: MediaQuality;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.qualityChip, selected && styles.selectedQuality]}>
      <Text style={[styles.qualityText, selected && styles.selectedQualityText]}>
        {quality.label}
        {quality.estimatedSizeBytes ? ` · ${formatBytes(quality.estimatedSizeBytes)}` : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  logo: {
    color: colors.text,
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: 0,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    color: colors.muted,
    fontSize: 15,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  label: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  input: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: 15,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    writingDirection: 'rtl',
  },
  buttonRow: {
    flexDirection: 'row-reverse',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  rowButton: {
    flex: 1,
  },
  analysisHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  badge: {
    borderRadius: radius.sm,
    fontSize: 12,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    writingDirection: 'rtl',
  },
  goodBadge: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
  },
  badBadge: {
    backgroundColor: colors.dangerSoft,
    color: colors.danger,
  },
  fileName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    marginTop: spacing.lg,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  meta: {
    color: colors.muted,
    fontSize: 13,
    marginTop: spacing.xs,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  qualityRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  qualityChip: {
    backgroundColor: colors.surfaceStrong,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedQuality: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  qualityText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  selectedQualityText: {
    color: colors.text,
  },
  helpText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 22,
    marginTop: spacing.lg,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  privacyStrip: {
    backgroundColor: colors.blueSoft,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  privacyText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
