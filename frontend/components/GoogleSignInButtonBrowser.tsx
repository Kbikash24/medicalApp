import { useSSO } from "@clerk/expo/experimental";
import { Ionicons } from "@expo/vector-icons";
import * as AuthSession from "expo-auth-session";
import Constants from "expo-constants";
import { isRunningInExpoGo } from "expo";
import { getBundleOrigin } from "expo/internal/bundle-origin";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, Text } from "react-native";
import { authStyles as s } from "../lib/authStyles";

// Closes the auth popup on web once Google redirects back.
WebBrowser.maybeCompleteAuthSession();

// Expo Go may report a "bare" environment, which makes makeRedirectUri use the app's own
// `frontend://` scheme; Expo Go only handles exp(s):// links back to the dev server.
function getRedirectUrl() {
  if (Platform.OS !== "web" && isRunningInExpoGo()) {
    const origin = getBundleOrigin();
    const { host, protocol } = origin
      ? new URL(origin)
      : { host: Constants.expoConfig?.hostUri, protocol: "http:" };
    if (host) {
      return `${protocol === "https:" ? "exps" : "exp"}://${host}/--/sso-callback`;
    }
  }
  return AuthSession.makeRedirectUri({ path: "sso-callback" });
}

// Browser-based Google OAuth via Clerk; works in Expo Go and on web.
export default function GoogleSignInButtonBrowser() {
  const { startSSOFlow } = useSSO();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  const onPress = async () => {
    setBusy(true);
    try {
      const redirectUrl = getRedirectUrl();
      if (__DEV__) {
        console.log("[google sso] redirectUrl", redirectUrl, {
          isRunningInExpoGo: isRunningInExpoGo(),
          executionEnvironment: Constants.executionEnvironment,
          hostUri: Constants.expoConfig?.hostUri,
        });
      }

      // On success the session is activated and the auth guards in _layout switch to
      // the home screen; navigating to "/" here races the guard and hits "Unmatched route".
      const { createdSessionId, authSessionResult, signIn, signUp } =
        await startSSOFlow({ strategy: "oauth_google", redirectUrl });

      if (__DEV__) {
        console.log("[google sso] result", {
          type: authSessionResult?.type,
          createdSessionId,
          signInStatus: signIn?.status,
          signUpStatus: signUp?.status,
          missingFields: signUp?.missingFields,
        });
      }

      if (authSessionResult?.type !== "success" || createdSessionId) return;

      // Google succeeded but Clerk couldn't finish, e.g. the instance requires extra
      // sign-up fields (phone, username) that Google doesn't provide.
      const missing = signUp?.missingFields?.length
        ? `Missing: ${signUp.missingFields.join(", ")}.`
        : "";
      Alert.alert(
        "Couldn't finish Google sign-in",
        `Sign-in: ${signIn?.status ?? "-"}, sign-up: ${signUp?.status ?? "-"}. ${missing}`,
      );
    } catch (err: any) {
      Alert.alert(
        "Google sign-in failed",
        err?.errors?.[0]?.longMessage ?? err?.message ?? "Please try again.",
      );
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
