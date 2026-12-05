import React from "react";
import { Pressable, Text, View } from "react-native";
import { authStyles as s } from "../lib/authStyles";

export type AuthMethod = "email" | "phone";

export default function AuthMethodToggle({
  method,
  onChange,
}: {
  method: AuthMethod;
  onChange: (method: AuthMethod) => void;
}) {
  return (
    <View style={s.toggleRow}>
      {(["email", "phone"] as const).map((m) => (
        <Pressable
          key={m}
          style={[s.toggleButton, method === m && s.toggleButtonActive]}
          onPress={() => onChange(m)}
        >
          <Text style={[s.toggleText, method === m && s.toggleTextActive]}>
            {m === "email" ? "Email" : "Phone"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
