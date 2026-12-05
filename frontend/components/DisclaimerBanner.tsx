import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { legal } from "../lib/legal";

export default function DisclaimerBanner({
  showHindi,
}: {
  showHindi: boolean;
}) {
  return (
    <View style={styles.banner}>
      <Ionicons name="information-circle" size={20} color="#f59e0b" />
      <Text style={styles.text}>
        {showHindi ? legal.hi.banner : legal.en.banner}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  text: {
    flex: 1,
    color: "#fcd34d",
    fontSize: 13,
    lineHeight: 19,
  },
});
