import { router, Tabs } from 'expo-router';

import { type NavItem, PrototypeTabBar } from '@/components/prototype-tab-bar';
import { withProposalsBadge } from '@/data/lecturer-plan';
import { useRoomProposals } from '@/state/room-proposals';

const LECTURER_TABS: NavItem[] = [
  { name: 'index', title: 'Plan', icon: 'cal' },
  { name: 'change-tab', title: 'Zmiana', icon: 'pencil' },
  { name: 'proposals', title: 'Propozycje', icon: 'inbox' },
  { name: 'message', title: 'Komunikat', icon: 'send' },
  { name: 'settings', title: 'Ustawienia', icon: 'user' },
];

/** Lecturer navigation from ProwadzacyPlan.dc.html; "Zmiana" opens the full-screen form, as in the prototype. */
export default function LecturerTabsLayout() {
  const { pendingCount } = useRoomProposals();
  const items = withProposalsBadge(LECTURER_TABS, pendingCount);

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PrototypeTabBar {...props} items={items} />}>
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
