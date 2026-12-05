import { useSignInWithGoogle } from "@clerk/expo/google";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text } from "react-native";
import { authStyles as s } from "../lib/authStyles";

export default function GoogleSignInButtonNative() {
  const { startGoogleAuthenticationFlow } = useSignInWithGoogle();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const onPress = async () => {
    setBusy(true);
    try {
      const { createdSessionId, setActive } =
        await startGoogleAuthenticationFlow();
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        router.replace("/");
      }
    } catch (err: any) {
      if (err?.code === "SIGN_IN_CANCELLED" || err?.code === "-5") return;
      Alert.alert("Google sign-in failed", err?.message ?? "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      style={[s.googleButton, busy && s.buttonDisabled]}
      onPress={onPress}
      disabled={busy}
    >
      {busy ? (
        <ActivityIndicator size="small" color="#111827" />
      ) : (
        <Ionicons name="logo-google" size={20} color="#111827" />
      )}
      <Text style={s.googleButtonText}>Continue with Google</Text>
    </Pressable>
  );
}
