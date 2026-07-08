import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { SocialMediaInfo } from '../../modules/azman-downloader/src/AzmanDownloader.types';
import { ActionButton } from '../components/ActionButton';
import { GlassCard } from '../components/GlassCard';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { analyzeNativeSocialUrl } from '../services/download/nativeDownloadEngine';
import { colors, radius, spacing } from '../theme';
import { MediaQuality } from '../types/download';
import { formatBytes } from '../utils/format';
import { analyzeUrl, detectSocialPlatform, isSocialUrl } from '../utils/url';

export function HomeScreen() {
  const params = useLocalSearchParams<{ socialAnalyze?: string }>();
  const urlInput = useDownloadStore((state) => state.urlInput);
  const selectedQuality = useDownloadStore((state) => state.selectedQuality);
  const setUrlInput = useDownloadStore((state) => state.setUrlInput);
  const setSelectedQuality = useDownloadStore((state) => state.setSelectedQuality);
  const addDownload = useDownloadStore((state) => state.addDownload);
  const addSocialDownload = useDownloadStore((state) => state.addSocialDownload);
  const ensureDownloadFolder = useDownloadStore((state) => state.ensureDownloadFolder);
  const lastError = useDownloadStore((state) => state.lastError);
  const analysis = useMemo(() => analyzeUrl(urlInput), [urlInput]);
  const socialUrl = useMemo(() => isSocialUrl(urlInput), [urlInput]);
  const socialPlatform = useMemo(() => detectSocialPlatform(urlInput), [urlInput]);
  const [socialInfo, setSocialInfo] = useState<SocialMediaInfo | null>(null);
  const [socialError, setSocialError] = useState<string>();
  const [isAnalyzingSocial, setIsAnalyzingSocial] = useState(false);
  const [showAdvancedFormats, setShowAdvancedFormats] = useState(false);
  const [lastAutoAnalyzeToken, setLastAutoAnalyzeToken] = useState<string>();
  const autoAnalyzeToken = typeof params.socialAnalyze === 'string' ? params.socialAnalyze : undefined;
  const socialQualities = useMemo(() => socialInfo?.formats ?? [], [socialInfo]);
  const visibleSocialQualities = useMemo(
    () => socialQualities.filter((quality) => showAdvancedFormats || !quality.isAdvanced),
    [showAdvancedFormats, socialQualities],
  );
  const visibleQualities = socialInfo ? visibleSocialQualities : analysis.qualities;

  useEffect(() => {
    const qualities = visibleQualities.length ? visibleQualities : socialQualities;
    if (qualities.length && !qualities.find((quality) => quality.id === selectedQuality?.id)) {
      setSelectedQuality(qualities[0]);
    }
  }, [selectedQuality?.id, setSelectedQuality, socialQualities, visibleQualities]);

  useEffect(() => {
    setSocialInfo(null);
    setSocialError(undefined);
    setShowAdvancedFormats(false);
  }, [urlInput]);

  useEffect(() => {
    if (
      !autoAnalyzeToken ||
      autoAnalyzeToken === lastAutoAnalyzeToken ||
      !socialUrl ||
      socialInfo ||
      isAnalyzingSocial
    ) {
      return;
    }

    setLastAutoAnalyzeToken(autoAnalyzeToken);
    void handleAnalyzeSocial(true);
  }, [autoAnalyzeToken, isAnalyzingSocial, lastAutoAnalyzeToken, socialInfo, socialUrl]);

  async function handlePaste() {
    const value = await Clipboard.getStringAsync();
    setUrlInput(value.trim());
  }

  async function handleAnalyzeSocial(showAlert = false) {
    if (!socialUrl) {
      return;
    }

    setIsAnalyzingSocial(true);
    setSocialError(undefined);

    try {
      const info = await analyzeNativeSocialUrl(urlInput);
      setSocialInfo(info);
      const firstQuality = info.formats.find((quality) => !quality.isAdvanced) ?? info.formats[0];
      setSelectedQuality(firstQuality);
    } catch (error) {
      const message = friendlySocialError(error);
      setSocialError(message);
      if (showAlert) {
        Alert.alert(faAf.home.analysis, message);
      }
    } finally {
      setIsAnalyzingSocial(false);
    }
  }

  async function handleDownload() {
    if (socialUrl && !socialInfo) {
      await handleAnalyzeSocial();
      return;
    }

    if (!analysis.isValid && !socialInfo) {
      Alert.alert(faAf.home.analysis, analysis.error ?? faAf.home.invalid);
      return;
    }

    const hasFolder = await ensureDownloadFolder();

    if (!hasFolder) {
      Alert.alert(faAf.settings.folder, 'برای شروع دانلود یک پوشه ذخیره‌سازی انتخاب کنید.');
      return;
    }

    const ok = socialInfo
      ? addSocialDownload(socialInfo, selectedQuality ?? socialInfo.formats[0])
      : addDownload(urlInput, selectedQuality);

    if (!ok) {
      Alert.alert(faAf.home.analysis, lastError ?? faAf.home.invalid);
    }
  }

  function openSocialLogin() {
    router.push({
      pathname: '/social-login',
      params: { platform: socialPlatform, returnTo: 'home' },
    });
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
            label={isAnalyzingSocial ? faAf.home.analyzingSocial : socialUrl && !socialInfo ? faAf.home.analyzeSocial : faAf.actions.download}
            icon={isAnalyzingSocial ? "…" : socialUrl && !socialInfo ? "↻" : "↓"}
            onPress={handleDownload}
            disabled={isAnalyzingSocial || (!analysis.isValid && !socialInfo)}
            style={styles.rowButton}
          />
        </View>
      </GlassCard>

      <GlassCard>
        <View style={styles.analysisHeader}>
          <Text style={[styles.badge, analysis.isValid || socialInfo ? styles.goodBadge : styles.badBadge]}>
            {isAnalyzingSocial
              ? faAf.home.analyzingSocial
              : socialInfo
                ? faAf.home.socialReady
                : analysis.isValid
                  ? faAf.home.ready
                  : faAf.home.invalid}
          </Text>
          <Text style={styles.sectionTitle}>{faAf.home.quality}</Text>
        </View>

        {socialInfo ? (
          <>
            <View style={styles.socialHeader}>
              {socialInfo.thumbnailUrl ? <Image source={{ uri: socialInfo.thumbnailUrl }} style={styles.thumbnail} /> : null}
              <View style={styles.socialTitleBlock}>
                <Text numberOfLines={2} style={styles.fileName}>{socialInfo.title}</Text>
                <Text style={styles.meta}>
                  {platformLabel(socialInfo.platform)} · {socialInfo.extractor ?? faAf.source.social}
                </Text>
              </View>
            </View>
            <Text style={styles.noticeText}>{faAf.home.socialNotice}</Text>
            <View style={styles.qualityRow}>
              {visibleSocialQualities.map((quality) => (
                <QualityChip
                  key={quality.id}
                  quality={quality}
                  selected={selectedQuality?.id === quality.id}
                  onPress={() => setSelectedQuality(quality)}
                />
              ))}
            </View>
            {socialQualities.some((quality) => quality.isAdvanced) ? (
              <ActionButton
                label={showAdvancedFormats ? faAf.home.hideAdvancedFormats : faAf.home.advancedFormats}
                icon={showAdvancedFormats ? "−" : "+"}
                onPress={() => setShowAdvancedFormats((value) => !value)}
                variant="ghost"
                style={styles.advancedButton}
              />
            ) : null}
          </>
        ) : analysis.isValid ? (
          <>
            <Text style={styles.fileName}>{analysis.fileName}</Text>
            <Text style={styles.meta}>
              {faAf.source[analysis.sourceType]} · {faAf.categories[analysis.category]}
            </Text>
            {socialUrl ? (
              <>
                <Text style={styles.helpText}>{faAf.home.socialAnalyzeHint}</Text>
                <ActionButton
                  label={socialPlatform === 'instagram' ? faAf.home.loginInstagram : faAf.home.loginYoutube}
                  icon="↗"
                  onPress={openSocialLogin}
                  variant="secondary"
                  style={styles.loginButton}
                />
              </>
            ) : null}
            {!socialUrl ? (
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
            ) : null}
          </>
        ) : (
          <Text style={styles.helpText}>{analysis.error ?? faAf.home.invalid}</Text>
        )}
        {socialError ? (
          <>
            <Text style={styles.errorText}>{socialError}</Text>
            {socialUrl ? (
              <ActionButton
                label={socialPlatform === 'instagram' ? faAf.home.loginInstagram : faAf.home.loginYoutube}
                icon="↗"
                onPress={openSocialLogin}
                variant="secondary"
                style={styles.loginButton}
              />
            ) : null}
          </>
        ) : null}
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
      {quality.codecSummary || quality.resolution ? (
        <Text style={[styles.qualityMeta, selected && styles.selectedQualityText]}>
          {[quality.resolution, quality.codecSummary, quality.requiresPostProcessing ? 'FFmpeg' : undefined].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
    </Pressable>
  );
}

function friendlySocialError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes('Sign in') || message.includes('cookies') || message.includes('login') || message.includes('private')) {
    return 'برای دریافت این لینک وارد حساب خود شوید، سپس دوباره تلاش کنید.';
  }

  if (message.includes('Unsupported URL') || message.includes('not supported')) {
    return 'این صفحه توسط حل‌کننده شبکه اجتماعی پشتیبانی نشد.';
  }

  return message || 'تحلیل لینک شبکه اجتماعی ناکام شد.';
}

function platformLabel(platform: string): string {
  if (platform === 'youtube') {
    return 'YouTube';
  }
  if (platform === 'instagram') {
    return 'Instagram';
  }
  return faAf.source.social;
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  logo: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: 0,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 15,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  label: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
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
    fontFamily: 'sans-serif',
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
    fontFamily: 'sans-serif-medium',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  badge: {
    borderRadius: radius.sm,
    fontFamily: 'sans-serif-medium',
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
    fontFamily: 'sans-serif-medium',
    fontSize: 17,
    fontWeight: '800',
    marginTop: spacing.lg,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  meta: {
    color: colors.muted,
    fontFamily: 'sans-serif',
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
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedQuality: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  qualityText: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  qualityMeta: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 11,
    marginTop: 2,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  selectedQualityText: {
    color: colors.text,
  },
  helpText: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 14,
    lineHeight: 22,
    marginTop: spacing.lg,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  errorText: {
    color: colors.danger,
    fontFamily: 'sans-serif-medium',
    fontSize: 14,
    lineHeight: 22,
    marginTop: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  socialHeader: {
    alignItems: 'center',
    flexDirection: 'row-reverse',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  socialTitleBlock: {
    flex: 1,
  },
  thumbnail: {
    backgroundColor: colors.surfaceStrong,
    borderRadius: radius.sm,
    height: 72,
    width: 96,
  },
  noticeText: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 12,
    lineHeight: 20,
    marginTop: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  loginButton: {
    marginTop: spacing.md,
  },
  advancedButton: {
    marginTop: spacing.md,
  },
  privacyStrip: {
    backgroundColor: colors.blueSoft,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  privacyText: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
