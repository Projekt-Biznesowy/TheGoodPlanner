import { router, Tabs } from 'expo-router';

import { type NavItem, PrototypeTabBar } from '@/components/prototype-tab-bar';

const LECTURER_TABS: NavItem[] = [
  { name: 'index', title: 'Plan', icon: 'cal' },
  { name: 'change-tab', title: 'Zmiana', icon: 'pencil' },
  { name: 'proposals', title: 'Propozycje', icon: 'inbox', badge: 2 },
  { name: 'message', title: 'Komunikat', icon: 'send' },
  { name: 'settings', title: 'Ustawienia', icon: 'user' },
];

/** Lecturer navigation from ProwadzacyPlan.dc.html; "Zmiana" opens the full-screen form, as in the prototype. */
export default function LecturerTabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PrototypeTabBar {...props} items={LECTURER_TABS} />}>
      {LECTURER_TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.title }}
          listeners={
            tab.name === 'change-tab'
              ? {
                  tabPress: (event) => {
                    event.preventDefault();
                    router.push('/lecturer/change');
                  },
                }
              : undefined
          }
        />
      ))}
    </Tabs>
  );
}
