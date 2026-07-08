import { DefaultTheme, Slot, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useDownloadStore } from '../services/download/downloadStore';
import { getInitialSharedText, subscribeToSharedText } from '../services/download/nativeDownloadEngine';
import { colors } from '../theme';

const navigationTheme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surfaceStrong,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

export default function RootLayout() {
  const hydrate = useDownloadStore((state) => state.hydrate);
  const setUrlInput = useDownloadStore((state) => state.setUrlInput);

  useEffect(() => {
    void hydrate();
    void getInitialSharedText().then((text) => {
      if (text) {
        setUrlInput(text);
      }
    });

    const subscription = subscribeToSharedText(setUrlInput);
    return () => subscription.remove();
  }, [hydrate, setUrlInput]);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="dark" />
        <Slot />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
