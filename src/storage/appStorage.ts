import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppSettings, PersistedAppState } from '../types/download';

const stateKey = '@azman/mvp-state-v1';

export const defaultSettings: AppSettings = {
  language: 'fa-AF',
  downloadRoot: 'Downloads/AzMan',
  autoRetry: true,
};

export async function loadPersistedState(): Promise<PersistedAppState | undefined> {
  const raw = await AsyncStorage.getItem(stateKey);

  if (!raw) {
    return undefined;
  }

  try {
    return JSON.parse(raw) as PersistedAppState;
  } catch {
    await AsyncStorage.removeItem(stateKey);
    return undefined;
  }
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  await AsyncStorage.setItem(stateKey, JSON.stringify(state));
}
