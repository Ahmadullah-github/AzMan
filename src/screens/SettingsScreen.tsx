import { router } from 'expo-router';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { GlassCard } from '../components/GlassCard';
import { Screen } from '../components/Screen';
import { faAf } from '../locales/faAf';
import { useDownloadStore } from '../services/download/downloadStore';
import { deleteNativeSocialCookies } from '../services/download/nativeDownloadEngine';
import { colors, spacing } from '../theme';

export function SettingsScreen() {
  const settings = useDownloadStore((state) => state.settings);
  const updateSettings = useDownloadStore((state) => state.updateSettings);
  const chooseDownloadFolder = useDownloadStore((state) => state.chooseDownloadFolder);
  const clearHistory = useDownloadStore((state) => state.clearHistory);

  function confirmClearHistory() {
    Alert.alert(faAf.settings.clearHistory, 'همه موارد تاریخچه پاک شود؟', [
      { text: faAf.actions.cancel, style: 'cancel' },
      { text: faAf.actions.clear, style: 'destructive', onPress: clearHistory },
    ]);
  }

  function confirmDeleteSocialCookies() {
    Alert.alert(faAf.settings.deleteSocialCookies, 'ورودهای ذخیره‌شده یوتیوب و اینستاگرام پاک شود؟', [
      { text: faAf.actions.cancel, style: 'cancel' },
      {
        text: faAf.actions.clear,
        style: 'destructive',
        onPress: () => {
          void deleteNativeSocialCookies('all');
        },
      },
    ]);
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>{faAf.tabs.settings}</Text>
      </View>

      <GlassCard>
        <SettingRow label={faAf.settings.language} value="دری افغانستان" />
        <SettingRow label={faAf.settings.folder} value={settings.downloadRoot} />
        <ActionButton
          label="انتخاب پوشه"
          icon="↓"
          onPress={() => {
            void chooseDownloadFolder();
          }}
          variant="secondary"
          style={styles.folderButton}
        />
        <View style={styles.switchRow}>
          <Switch
            value={settings.autoRetry}
            onValueChange={(autoRetry) => updateSettings({ autoRetry })}
            trackColor={{ false: colors.track, true: colors.primarySoft }}
            thumbColor={settings.autoRetry ? colors.primary : '#F4F4F4'}
          />
          <Text style={styles.rowLabel}>{faAf.settings.autoRetry}</Text>
        </View>
      </GlassCard>

      <GlassCard>
        <Text style={styles.aboutTitle}>{faAf.settings.socialAccounts}</Text>
        <View style={styles.socialActions}>
          <ActionButton
            label={faAf.home.loginYoutube}
            icon="↗"
            onPress={() => router.push({ pathname: '/social-login', params: { platform: 'youtube' } })}
            variant="secondary"
            style={styles.socialButton}
          />
          <ActionButton
            label={faAf.home.loginInstagram}
            icon="↗"
            onPress={() => router.push({ pathname: '/social-login', params: { platform: 'instagram' } })}
            variant="secondary"
            style={styles.socialButton}
          />
        </View>
        <ActionButton
          label={faAf.settings.deleteSocialCookies}
          icon="×"
          onPress={confirmDeleteSocialCookies}
          variant="ghost"
          style={styles.folderButton}
        />
      </GlassCard>

      <GlassCard>
        <Text style={styles.aboutTitle}>{faAf.settings.about}</Text>
        <Text style={styles.aboutText}>{faAf.settings.version}</Text>
        <Text style={styles.aboutText}>رایگان، بدون تبلیغات و بدون حساب کاربری.</Text>
      </GlassCard>

      <ActionButton label={faAf.settings.clearHistory} icon="×" onPress={confirmClearHistory} variant="danger" />
    </Screen>
  );
}

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.rowValue}>{value}</Text>
      <Text style={styles.rowLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'flex-end',
  },
  title: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  settingRow: {
    alignItems: 'center',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
  },
  rowLabel: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  rowValue: {
    color: colors.muted,
    flex: 1,
    fontFamily: 'sans-serif',
    fontSize: 14,
    paddingRight: spacing.lg,
    textAlign: 'left',
  },
  folderButton: {
    marginTop: spacing.md,
  },
  socialActions: {
    flexDirection: 'row-reverse',
    gap: spacing.sm,
  },
  socialButton: {
    flex: 1,
  },
  aboutTitle: {
    color: colors.text,
    fontFamily: 'sans-serif-medium',
    fontSize: 17,
    fontWeight: '900',
    marginBottom: spacing.sm,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  aboutText: {
    color: colors.muted,
    fontFamily: 'sans-serif',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
