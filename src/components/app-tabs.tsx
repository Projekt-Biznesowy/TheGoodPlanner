import { Tabs } from 'expo-router';

import { type NavItem, PrototypeTabBar } from '@/components/prototype-tab-bar';

const STUDENT_TABS: NavItem[] = [
  { name: 'index', title: 'Plan', icon: 'cal' },
  { name: 'group', title: 'Grupa', icon: 'users' },
  { name: 'browse', title: 'Przeglądaj', icon: 'search' },
  { name: 'notifications', title: 'Powiadomienia', icon: 'bell', badge: 2 },
  { name: 'settings', title: 'Ustawienia', icon: 'user' },
];

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PrototypeTabBar {...props} items={STUDENT_TABS} />}>
      {STUDENT_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
