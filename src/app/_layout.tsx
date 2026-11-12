import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme, Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { PeriodProvider } from '@/context/period-context';
import { AuthProvider } from '@/context/auth-context';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <PeriodProvider>
          {Platform.OS !== 'web' && <AnimatedSplashOverlay />}
          <Stack screenOptions={{ headerShown: false }} />
        </PeriodProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
