import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { redirectTargetFor, routeAccessFor } from '@/state/home-route';
import { NotificationsProvider } from '@/state/notifications';
import { PlanPersonalizationProvider } from '@/state/plan-personalization';
import { PlanRepositoryProvider } from '@/state/plan-repository';
import { PreferencesProvider } from '@/state/preferences';
import { RoomProposalsProvider } from '@/state/room-proposals';
import { ScheduleProvider } from '@/state/schedule-store';
import { SessionProvider, useSession } from '@/state/session';
import { ThemePreferenceProvider, useThemePreference } from '@/state/theme-preference';

SplashScreen.preventAutoHideAsync();

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { resolvedScheme } = useThemePreference();
  const { user, isLoading } = useSession();
  const ready = fontsReady && !isLoading;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  const baseTheme = resolvedScheme === 'dark' ? DarkTheme : DefaultTheme;
  const palette = Colors[resolvedScheme];

  const navTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: palette.primary,
      background: palette.background,
      card: palette.nav,
      text: palette.text,
      border: palette.border,
      notification: palette.danger,
    },
  };

  const access = routeAccessFor(user);
  const fallbackHref = redirectTargetFor(user);

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
        }}>
        <Stack.Protected guard={access.auth} redirectTo={fallbackHref}>
          <Stack.Screen name="index" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="verify-email" />
        </Stack.Protected>
        <Stack.Protected guard={access.groupChoice} redirectTo={fallbackHref}>
          <Stack.Screen name="group-choice" />
        </Stack.Protected>
        <Stack.Protected guard={access.student} redirectTo={fallbackHref}>
          <Stack.Screen name="student" />
        </Stack.Protected>
        <Stack.Protected guard={access.starosta} redirectTo={fallbackHref}>
          <Stack.Screen name="starosta" />
        </Stack.Protected>
        <Stack.Protected guard={access.lecturer} redirectTo={fallbackHref}>
          <Stack.Screen name="lecturer" />
        </Stack.Protected>
        <Stack.Protected guard={access.admin} redirectTo={fallbackHref}>
          <Stack.Screen name="admin" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const fontsReady = fontsLoaded || fontError !== null;

  return (
    <ThemePreferenceProvider>
      <ScheduleProvider>
        <SessionProvider>
          <PreferencesProvider>
            <NotificationsProvider>
              <PlanPersonalizationProvider>
                <PlanRepositoryProvider>
                  <RoomProposalsProvider>
                    <RootNavigator fontsReady={fontsReady} />
                  </RoomProposalsProvider>
                </PlanRepositoryProvider>
              </PlanPersonalizationProvider>
            </NotificationsProvider>
          </PreferencesProvider>
        </SessionProvider>
      </ScheduleProvider>
    </ThemePreferenceProvider>
  );
}
