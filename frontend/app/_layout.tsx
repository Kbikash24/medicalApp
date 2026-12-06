import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { api, setTokenGetter } from "../lib/api";
import { ConsentContext, consentKey } from "../lib/consent";
import { cancelAllReminders, initReminders } from "../lib/reminders";

initReminders();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

type ConsentState = "unknown" | "accepted" | "required";

function RootNavigator() {
  const { isLoaded, isSignedIn, getToken, userId } = useAuth();
  const [consent, setConsent] = useState<ConsentState>("unknown");

  useEffect(() => {
    setTokenGetter(() => getToken());
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !userId) {
      setConsent("unknown");
      // Reminders belong to the signed-in user; don't leave them on a shared phone
      if (!isSignedIn) cancelAllReminders();
      return;
    }

    let cancelled = false;
    (async () => {
      if ((await AsyncStorage.getItem(consentKey(userId))) === "1") {
        if (!cancelled) setConsent("accepted");
        return;
      }
      try {
        // The free-tier backend can take a minute to wake up
        const { data } = await api.get(`${BACKEND_URL}/api/consent`, {
          timeout: 60000,
        });
        if (data.accepted) await AsyncStorage.setItem(consentKey(userId), "1");
        if (!cancelled) setConsent(data.accepted ? "accepted" : "required");
      } catch {
        // Unknown status: ask again rather than let the user through unchecked
        if (!cancelled) setConsent("required");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId]);

  const consentValue = useMemo(
    () => ({ markAccepted: () => setConsent("accepted") }),
    [],
  );

  if (!isLoaded || (isSignedIn && consent === "unknown")) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#0f0f23",
        }}
      >
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  return (
    <ConsentContext.Provider value={consentValue}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#0f0f23" },
          animation: "slide_from_right",
        }}
      >
        <Stack.Protected guard={!!isSignedIn && consent === "accepted"}>
          <Stack.Screen name="index" />
          <Stack.Screen name="scan" />
          <Stack.Screen name="prescription" />
          <Stack.Screen name="medicines" />
          <Stack.Screen name="history" />
          <Stack.Screen name="dashboard" />
          <Stack.Screen name="account" />
        </Stack.Protected>
        <Stack.Protected guard={!!isSignedIn && consent === "required"}>
          <Stack.Screen name="consent" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
        </Stack.Protected>
      </Stack>
    </ConsentContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </SafeAreaProvider>
    </ClerkProvider>
  );
}
