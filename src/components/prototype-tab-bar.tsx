import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { font, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export interface NavItem {
  /** Route name inside the Tabs navigator. */
  name: string;
  title: string;
  icon: IconName;
  badge?: number;
}

type PrototypeTabBarProps = BottomTabBarProps & { items: NavItem[] };

/** Bottom navigation drawn exactly like the prototype `<nav>` (Elementy UI · Nawigacja dolna). */
export function PrototypeTabBar({ state, emitter, navigateToTab, items }: PrototypeTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const activeName = state.routes[state.index]?.name;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.nav,
          borderTopColor: theme.border,
          paddingBottom: Math.max(insets.bottom, 22),
        },
      ]}>
      {items.map((item) => {
        const route = state.routes.find((r) => r.name === item.name);
        if (!route) {
          return null;
        }
        const focused = activeName === item.name;
        const color = focused ? theme.primaryInk : theme.textSecondary;

        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={item.name}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={item.badge ? `${item.title}, ${item.badge} nieprzeczytane` : item.title}
            onPress={onPress}
            style={styles.item}>
            <View style={[styles.pill, focused && { backgroundColor: theme.primarySoft }]}>
              <Icon name={item.icon} size={22} color={color} />
              {item.badge ? (
                <View style={[styles.badge, { backgroundColor: theme.danger }]}>
                  <Text style={[styles.badgeText, { color: theme.badgeText }]}>{item.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[Type.nav, focused && font(700), { color }]}>{item.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    ...font(800),
  },
});
