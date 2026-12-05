import { isRunningInExpoGo } from "expo";
import React from "react";
import { Platform, Text, View } from "react-native";
import { authStyles as s } from "../lib/authStyles";
import GoogleSignInButtonBrowser from "./GoogleSignInButtonBrowser";

const WEB_ID = process.env.EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID;
const ANDROID_ID = process.env.EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID;
const IOS_ID = process.env.EXPO_PUBLIC_CLERK_GOOGLE_IOS_CLIENT_ID;

const platformId =
  Platform.OS === "android" ? ANDROID_ID : Platform.OS === "ios" ? IOS_ID : "";
const inExpoGo = isRunningInExpoGo();

// The native Google module doesn't exist in Expo Go, so it must not be imported there.
// Without native client IDs (or in Expo Go / on web), fall back to browser-based OAuth.
const Button =
  WEB_ID && platformId && !inExpoGo
    ? require("./GoogleSignInButtonNative").default
    : GoogleSignInButtonBrowser;

export default function GoogleSignInButton() {
  return (
    <View>
      <Button />
      <View style={s.divider}>
        <View style={s.dividerLine} />
        <Text style={s.dividerText}>or</Text>
        <View style={s.dividerLine} />
      </View>
    </View>
  );
}
