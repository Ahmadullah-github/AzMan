import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MainNavigator } from './src/navigation/MainNavigator';
import { useDownloadStore } from './src/services/download/downloadStore';

export default function App() {
  const hydrate = useDownloadStore((state) => state.hydrate);
  const stopEngine = useDownloadStore((state) => state.stopEngine);

  useEffect(() => {
    void hydrate();
    return stopEngine;
  }, [hydrate, stopEngine]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <MainNavigator />
    </SafeAreaProvider>
  );
}
