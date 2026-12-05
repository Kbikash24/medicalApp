import React from "react";
import { StyleSheet, Text, View } from "react-native";

export default function SoonBadge({ hindi = false }: { hindi?: boolean }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.text}>{hindi ? "जल्द" : "Soon"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: {
    color: "#fbbf24",
    fontSize: 11,
    fontWeight: "700",
  },
});
