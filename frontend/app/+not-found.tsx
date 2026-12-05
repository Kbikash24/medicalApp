import { useAuth } from "@clerk/expo";
import { Redirect, usePathname } from "expo-router";
import { ActivityIndicator, View } from "react-native";

// Replaces the default "Unmatched route" screen (e.g. OAuth deep links that land
// before the session is active) by sending the user to the right place.
export default function NotFound() {
  const { isLoaded, isSignedIn } = useAuth();
  const pathname = usePathname();

  if (__DEV__) console.log("[not found]", pathname);

  if (!isLoaded) {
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

  return <Redirect href={isSignedIn ? "/" : "/sign-in"} />;
}
