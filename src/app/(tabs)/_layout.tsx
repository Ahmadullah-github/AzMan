import { Tabs } from 'expo-router';
import { Text } from 'react-native';

import { faAf } from '../../locales/faAf';
import { colors } from '../../theme';

const tabLabels = {
  index: faAf.tabs.home,
  downloads: faAf.tabs.downloads,
  history: faAf.tabs.history,
  files: faAf.tabs.files,
  settings: faAf.tabs.settings,
};

const tabIcons = {
  index: '⌂',
  downloads: '↓',
  history: '◷',
  files: '□',
  settings: '⚙',
};

type TabName = keyof typeof tabLabels;

export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={({ route }) => {
        const name = route.name as TabName;
        return {
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabel: tabLabels[name],
          tabBarLabelStyle: {
            fontFamily: 'sans-serif-medium',
            fontSize: 11,
            fontWeight: '700',
            writingDirection: 'rtl',
          },
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontFamily: 'sans-serif-medium', fontSize: 18, fontWeight: '800' }}>
              {tabIcons[name]}
            </Text>
          ),
          tabBarStyle: {
            backgroundColor: colors.surfaceStrong,
            borderTopColor: colors.border,
            height: 64,
            paddingBottom: 8,
            paddingTop: 8,
          },
        };
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="downloads" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="files" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
