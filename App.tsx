import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MainNavigator } from './src/navigation/MainNavigator';
import { useDownloadStore } from './src/services/download/downloadStore';
import { getInitialSharedText, subscribeToSharedText } from './src/services/download/nativeDownloadEngine';

export default function App() {
  const hydrate = useDownloadStore((state) => state.hydrate);
  const stopEngine = useDownloadStore((state) => state.stopEngine);
  const setUrlInput = useDownloadStore((state) => state.setUrlInput);

  useEffect(() => {
    void hydrate();
    void getInitialSharedText().then((text) => {
      if (text) {
        setUrlInput(text);
      }
    });
    const subscription = subscribeToSharedText(setUrlInput);

    return () => {
      subscription.remove();
      stopEngine();
    };
  }, [hydrate, setUrlInput, stopEngine]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <MainNavigator />
    </SafeAreaProvider>
  );
}
