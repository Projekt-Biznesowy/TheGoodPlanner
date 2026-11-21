import { Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type TabIconName = SymbolViewProps['name'];

interface TabConfig {
  name: string;
  title: string;
  icon: TabIconName;
  badge?: number;
}

const TABS: TabConfig[] = [
  {
    name: 'index',
    title: 'Plan',
    icon: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  },
  {
    name: 'group',
    title: 'Grupa',
    icon: { ios: 'person.2', android: 'group', web: 'group' },
  },
  {
    name: 'browse',
    title: 'Przeglądaj',
    icon: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  },
  {
    name: 'notifications',
    title: 'Powiadomienia',
    icon: { ios: 'bell', android: 'notifications', web: 'notifications' },
    badge: 2,
  },
  {
    name: 'settings',
    title: 'Ustawienia',
    icon: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  },
];

export default function AppTabs() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 68,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          ...font(600),
          marginTop: 2,
        },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarBadge: tab.badge,
            tabBarBadgeStyle: tab.badge
              ? {
                  backgroundColor: theme.badgeRed,
                  color: theme.primaryText,
                  fontSize: 11,
                  ...font(700),
                  minWidth: 18,
                  height: 18,
                  lineHeight: 17,
                }
              : undefined,
            tabBarIcon: ({ focused, color }) => (
              <View
                style={[
                  styles.iconPill,
                  focused && { backgroundColor: theme.primarySoft },
                ]}>
                <SymbolView name={tab.icon} size={20} tintColor={color} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
