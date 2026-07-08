import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { ActionButton } from '../components/ActionButton';
import { faAf } from '../locales/faAf';
import { hasNativeSocialCookies } from '../services/download/nativeDownloadEngine';
import { colors, spacing } from '../theme';

export default function SocialLoginRoute() {
  const params = useLocalSearchParams<{ platform?: string; returnTo?: string }>();
  const platform = params.platform === 'instagram' ? 'instagram' : 'youtube';
  const returnToHome = params.returnTo === 'home';
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<string>();
  const loginUrl = platform === 'instagram' ? 'https://www.instagram.com/accounts/login/' : 'https://m.youtube.com/';

  async function handleDone() {
    const hasCookies = await hasNativeSocialCookies(platform).catch(() => false);
    setMessage(hasCookies ? 'ورود ذخیره شد. حالا دوباره لینک را تحلیل کنید.' : 'کوکی ورود پیدا نشد. اگر وارد شده‌اید چند ثانیه صبر کنید و دوباره بزنید.');
    if (hasCookies) {
      setTimeout(() => {
        if (returnToHome) {
          router.replace({ pathname: '/', params: { socialAnalyze: String(Date.now()) } });
          return;
        }

        router.back();
      }, 600);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <ActionButton label={faAf.actions.cancel} icon="×" onPress={() => router.back()} variant="ghost" style={styles.headerButton} />
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{platform === 'instagram' ? faAf.home.loginInstagram : faAf.home.loginYoutube}</Text>
          <Text style={styles.subtitle}>
            {platform === 'instagram' ? 'پس از ورود به اینستاگرام، ذخیره را بزنید.' : 'پس از باز شدن یوتیوب و ورود به حساب، ذخیره را بزنید.'}
          </Text>
        </View>
        <ActionButton label={faAf.actions.save} icon="✓" onPress={handleDone} variant="primary" style={styles.headerButton} />
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}

      <View style={styles.webViewWrap}>
        {isLoading ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : null}
        <WebView
          source={{ uri: loginUrl }}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          javaScriptEnabled
          domStorageEnabled
          onLoadEnd={() => setIsLoading(false)}
          style={styles.webView}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    backgroundColor: colors.surfaceStrong,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row-reverse',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xl,
  },
  headerButton: {
    minWidth: 96,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  subtitle: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 12,
    marginTop: 2,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  message: {
    backgroundColor: colors.primarySoft,
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 13,
    padding: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  webViewWrap: {
    flex: 1,
  },
  loader: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: spacing.xl,
    zIndex: 1,
  },
  webView: {
    flex: 1,
  },
});
