import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { comingSoon } from "../lib/comingSoon";

type Route = "/" | "/history" | "/medicines" | "/dashboard" | "/account";

const ITEMS: {
  label: string;
  hindi: string;
  route?: Route;
  icon: (color: string) => React.ReactNode;
}[] = [
  {
    label: "Home",
    hindi: "होम",
    route: "/",
    icon: (c) => <Ionicons name="home-outline" size={22} color={c} />,
  },
  {
    label: "Reports",
    hindi: "रिपोर्ट",
    route: "/history",
    icon: (c) => <Ionicons name="document-text-outline" size={22} color={c} />,
  },
  {
    label: "Medicines",
    hindi: "दवाइयाँ",
    route: "/medicines",
    icon: (c) => <MaterialCommunityIcons name="pill" size={22} color={c} />,
  },
  {
    label: "Insights",
    hindi: "इनसाइट्स",
    route: "/dashboard",
    icon: (c) => <Ionicons name="stats-chart-outline" size={22} color={c} />,
  },
  {
    label: "Profile",
    hindi: "प्रोफ़ाइल",
    route: "/account",
    icon: (c) => <Ionicons name="person-outline" size={22} color={c} />,
  },
];

export default function BottomNav({
  showHindi = false,
}: {
  showHindi?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View style={styles.bar}>
      {ITEMS.map((item) => {
        const active = item.route === pathname;
        const color = active ? "#818cf8" : "#9ca3af";
        const label = showHindi ? item.hindi : item.label;

        return (
          <Pressable
            key={item.label}
            style={styles.item}
            onPress={() => {
              if (!item.route) return comingSoon(label, showHindi);
              if (!active) router.replace(item.route);
            }}
          >
            {item.icon(color)}
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#2d2d5a",
    backgroundColor: "#0f0f23",
    paddingTop: 8,
    paddingBottom: 4,
  },
  item: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
  },
});
