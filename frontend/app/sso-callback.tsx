import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

// Google OAuth deep-links here before Clerk has activated the session, while "/" is
// still guarded, so wait for sign-in to finish before redirecting.
export default function SSOCallback() {
  const { isLoaded, isSignedIn } = useAuth();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 15000);
    return () => clearTimeout(t);
  }, []);

  if (isLoaded && isSignedIn) return <Redirect href="/" />;
  if (timedOut) return <Redirect href="/sign-in" />;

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
