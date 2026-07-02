import { DefaultTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';

import { faAf } from '../locales/faAf';
import { colors } from '../theme';
import { RootTabParamList } from '../types/download';
import { DownloadsScreen } from '../screens/DownloadsScreen';
import { FilesScreen } from '../screens/FilesScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

const Tab = createBottomTabNavigator<RootTabParamList>();

const navigationTheme: Theme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    primary: colors.primary,
    background: colors.background,
    card: colors.surfaceStrong,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

const tabLabels: Record<keyof RootTabParamList, string> = {
  Home: faAf.tabs.home,
  Downloads: faAf.tabs.downloads,
  History: faAf.tabs.history,
  Files: faAf.tabs.files,
  Settings: faAf.tabs.settings,
};

const tabIcons: Record<keyof RootTabParamList, string> = {
  Home: '⌂',
  Downloads: '↓',
  History: '◷',
  Files: '□',
  Settings: '⚙',
};

export function MainNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabel: tabLabels[route.name],
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
            writingDirection: 'rtl',
          },
          tabBarIcon: ({ color }) => (
            <Text style={{ color, fontSize: 19, fontWeight: '800' }}>{tabIcons[route.name]}</Text>
          ),
          tabBarStyle: {
            backgroundColor: colors.surfaceStrong,
            borderTopColor: colors.border,
            height: 64,
            paddingBottom: 8,
            paddingTop: 8,
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Downloads" component={DownloadsScreen} />
        <Tab.Screen name="History" component={HistoryScreen} />
        <Tab.Screen name="Files" component={FilesScreen} />
        <Tab.Screen name="Settings" component={SettingsScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
