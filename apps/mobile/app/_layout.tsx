import "@/global.css";

import { enforceRtl } from "@/lib/rtl";

enforceRtl();

import { AuthProvider, useAuth } from "@/components/auth-provider";
import { LibraryProvider } from "@/components/library-provider";
import { fontFamily } from "@/lib/design";
import { NAV_THEME, THEME } from "@/lib/theme";
import { PortalHost } from "@rn-primitives/portal";
import {
  Heebo_400Regular,
  Heebo_500Medium,
  Heebo_600SemiBold,
  Heebo_700Bold,
} from "@expo-google-fonts/heebo";
import { useFonts } from "expo-font";
import { Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect } from "react";
import { Platform } from "react-native";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Heebo_400Regular,
    Heebo_500Medium,
    Heebo_600SemiBold,
    Heebo_700Bold,
  });

  useEffect(() => {
    if (error) {
      throw error;
    }
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootNavigator />;
}

function AuthenticatedStack() {
  const { status } = useAuth();
  const { colorScheme } = useColorScheme();
  const colors = THEME[colorScheme === "dark" ? "dark" : "light"];
  if (status === "loading") {
    return null;
  }
  const signedIn = status === "signedIn";
  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { fontFamily: fontFamily.bold, fontSize: 20 },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="recipe/[id]" options={{ title: "מתכון" }} />
        <Stack.Screen name="cook/[id]" options={{ title: "מצב בישול" }} />
        <Stack.Screen name="add/index" options={{ title: "מתכון חדש" }} />
        <Stack.Screen name="add/processing" options={{ title: "מפענחים" }} />
        <Stack.Screen name="add/review" options={{ title: "בדיקה ועריכה" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

function RootNavigator() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === "dark" ? "dark" : "light";

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  return (
    <ThemeProvider value={NAV_THEME[scheme]}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <AuthProvider>
        <LibraryProvider>
          <AuthenticatedStack />
        </LibraryProvider>
      </AuthProvider>
      <PortalHost />
    </ThemeProvider>
  );
}
