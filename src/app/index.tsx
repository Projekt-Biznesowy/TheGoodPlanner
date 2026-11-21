import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { font } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type DemoRole, useDemoRole } from '@/state/demo-role';

const DEMO_ACCOUNTS: { role: DemoRole; label: string }[] = [
  { role: 'student', label: 'Student' },
  { role: 'prowadzacy', label: 'Prowadząca' },
  { role: 'admin', label: 'Admin' },
];

/**
 * Start screen from the prototype login (Main.dc.html): hero and the "KONTA DEMO" box.
 * The e-mail/password form above the box comes with SCRUM-43.
 */
export default function StartScreen() {
  const theme = useTheme();
  const { signIn } = useDemoRole();

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.screen}>
      <View style={[styles.hero, { backgroundColor: theme.heroCard }]}>
        <View style={styles.logo}>
          <Icon name="logo" size={28} color="#FFFFFF" strokeWidth={1.8} />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>TheGoodPlanner</Text>
          <Text style={styles.heroLead}>
            Twój plan zajęć na Politechnice Krakowskiej. Od studentów dla studentów.
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <View style={[styles.demoBox, { borderColor: theme.border }]}>
          <Text style={[styles.demoLabel, { color: theme.textSecondary }]}>KONTA DEMO (tylko w prototypie)</Text>
          <View style={styles.demoRow}>
            {DEMO_ACCOUNTS.map((account) => (
              <Pressable
                key={account.role}
                accessibilityRole="button"
                onPress={() => signIn(account.role)}
                style={({ pressed }) => [
                  styles.demoButton,
                  { backgroundColor: theme.backgroundElement },
                  pressed && styles.pressed,
                ]}>
                <Text style={[styles.demoButtonText, { color: theme.text }]}>{account.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
  },
  hero: {
    paddingTop: 60,
    paddingHorizontal: 28,
    paddingBottom: 30,
    gap: 16,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    gap: 6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.6,
    ...font(800),
  },
  heroLead: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 15,
    lineHeight: 21.75,
    ...font(400),
  },
  body: {
    paddingTop: 22,
    paddingHorizontal: 24,
  },
  demoBox: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  demoLabel: {
    fontSize: 12,
    ...font(700),
  },
  demoRow: {
    flexDirection: 'row',
    gap: 6,
  },
  demoButton: {
    flex: 1,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoButtonText: {
    fontSize: 12,
    ...font(700),
  },
  pressed: {
    opacity: 0.85,
  },
});
