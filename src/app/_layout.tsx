import {
    DarkTheme,
    DefaultTheme,
    Stack,
    ThemeProvider,
    useRouter,
    useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import {
    ActivityIndicator,
    Platform,
    useColorScheme,
    View,
} from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthProvider, useAuth } from "@/context/auth-context";
import { PeriodProvider } from "@/context/period-context";

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { currentStudent, isLoaded } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoaded) return;

    // Route segment pertama (misal: 'dashboard', 'login', 'register', 'rekap', dst.)
    const currentRoute = segments[0] as string | undefined;
    const isPublicRoute =
      !currentRoute ||
      currentRoute === "login" ||
      currentRoute === "register" ||
      currentRoute === "index";

    if (!currentStudent && !isPublicRoute) {
      // Jika belum login dan mencoba mengakses route terproteksi (dashboard, bendahara, rekap, riwayat)
      router.replace("/login");
    } else if (currentStudent && isPublicRoute) {
      // Jika sudah login dan membuka halaman publik (/, /index, /login, /register), arahkan ke dashboard
      router.replace("/dashboard");
    } else if (
      currentStudent &&
      currentRoute === "bendahara" &&
      currentStudent.role !== "bendahara"
    ) {
      // Proteksi tambahan: Mahasiswa biasa dilarang mengakses panel admin /bendahara
      router.replace("/dashboard");
    }
  }, [currentStudent, isLoaded, segments]);

  if (!isLoaded) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#006c49",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="large" color="#ffffff" />
      </View>
    );
  }

  return (
    <>
      {Platform.OS !== "web" && <AnimatedSplashOverlay />}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          animationDuration: 180,
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <PeriodProvider>
          <RootNavigator />
        </PeriodProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
