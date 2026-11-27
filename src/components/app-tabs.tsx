import { Tabs } from 'expo-router';

import { type NavItem, PrototypeTabBar } from '@/components/prototype-tab-bar';
import { badgeFor } from '@/data/notifications';
import { useNotifications } from '@/state/notifications';

const STUDENT_TABS: NavItem[] = [
  { name: 'plan', title: 'Plan', icon: 'cal' },
  { name: 'group', title: 'Grupa', icon: 'users' },
  { name: 'browse', title: 'Przeglądaj', icon: 'search' },
  { name: 'notifications', title: 'Powiadomienia', icon: 'bell' },
  { name: 'settings', title: 'Ustawienia', icon: 'user' },
];

export default function AppTabs() {
  const { unreadCount } = useNotifications();
  const items = STUDENT_TABS.map((tab) =>
    tab.name === 'notifications' ? { ...tab, badge: badgeFor(unreadCount) } : tab,
  );

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PrototypeTabBar {...props} items={items} />}>
      {STUDENT_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
