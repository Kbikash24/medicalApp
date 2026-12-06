import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomNav from "../components/BottomNav";
import SoonBadge from "../components/SoonBadge";
import { api } from "../lib/api";
import { doseKey, localDateKey, missedDoses } from "../lib/medication";
import { comingSoon } from "../lib/comingSoon";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

function greeting(hindi: boolean) {
  const hour = new Date().getHours();
  if (hour < 12) return hindi ? "शुभ प्रभात" : "Good morning";
  if (hour < 17) return hindi ? "शुभ दोपहर" : "Good afternoon";
  return hindi ? "शुभ संध्या" : "Good evening";
}

export default function HomeScreen() {
  const router = useRouter();
  const [showHindi, setShowHindi] = useState(false);
  const [reportCount, setReportCount] = useState<number | null>(null);
  const [medicineCount, setMedicineCount] = useState<number | null>(null);
  const [missedCount, setMissedCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        api.get(`${BACKEND_URL}/api/medications`, { timeout: 60000 }),
        api.get(`${BACKEND_URL}/api/doses`, {
          params: { date: localDateKey() },
          timeout: 60000,
        }),
      ])
        .then(([medsResponse, dosesResponse]) => {
          if (!active) return;
          const taken = new Set<string>(
            dosesResponse.data.map(
              (d: { medication_id: string; time: string }) =>
                doseKey(d.medication_id, d.time),
            ),
          );
          setMissedCount(missedDoses(medsResponse.data, taken).length);
        })
        .catch(() => {
          if (active) setMissedCount(0);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .get(`${BACKEND_URL}/api/stats`, {
          params: { date: localDateKey() },
          timeout: 60000,
        })
        .then((response) => {
          if (!active) return;
          setReportCount(response.data.reports_saved);
          setMedicineCount(response.data.active_medicines);
        })
        .catch(() => {
          if (!active) return;
          setReportCount(null);
          setMedicineCount(null);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const t = (en: string, hi: string) => (showHindi ? hi : en);

  const actions = [
    {
      title: t("Scan Report", "रिपोर्ट स्कैन"),
      subtitle: t("Upload PDF or image", "PDF या फोटो अपलोड करें"),
      icon: <Ionicons name="scan-outline" size={26} color="#e5e7eb" />,
      onPress: () => router.push("/scan"),
    },
    {
      title: t("Prescription", "पर्चा"),
      subtitle: t("Scan prescription", "पर्चा स्कैन करें"),
      icon: (
        <MaterialCommunityIcons name="prescription" size={26} color="#e5e7eb" />
      ),
      onPress: () => router.push("/prescription"),
    },
    {
      title: t("Ask AI", "AI से पूछें"),
      subtitle: t(
        "Ask about your health records",
        "अपने रिकॉर्ड के बारे में पूछें",
      ),
      icon: <Ionicons name="chatbubble-outline" size={26} color="#e5e7eb" />,
      soon: true,
    },
    {
      title: t("Track Health", "स्वास्थ्य ट्रैक करें"),
      subtitle: t("Vitals and daily metrics", "वाइटल्स और रोज़ के आँकड़े"),
      icon: <Ionicons name="pulse-outline" size={26} color="#e5e7eb" />,
      soon: true,
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Text style={styles.greeting}>{greeting(showHindi)} 👋</Text>
          <View style={styles.topActions}>
            <Pressable
              style={styles.langPill}
              onPress={() => setShowHindi(!showHindi)}
            >
              <Text style={styles.langPillText}>{showHindi ? "EN" : "हि"}</Text>
            </Pressable>
            <Pressable
              hitSlop={10}
              onPress={() => router.push("/notifications")}
            >
              <Ionicons
                name="notifications-outline"
                size={24}
                color="#e5e7eb"
              />
              {missedCount > 0 && <View style={styles.bellDot} />}
            </Pressable>
          </View>
        </View>

        <Text style={styles.title}>{t("Your Health", "आपका स्वास्थ्य")}</Text>
        <Text style={styles.subtitle}>
          {t("Your personal health overview", "आपके स्वास्थ्य का सारांश")}
        </Text>

        <View style={styles.statsRow}>
          <Pressable
            style={[styles.statCard, styles.statGreen]}
            onPress={() => router.replace("/history")}
          >
            <Ionicons name="document-text-outline" size={22} color="#22c55e" />
            <Text style={[styles.statNumber, { color: "#22c55e" }]}>
              {reportCount ?? "–"}
            </Text>
            <Text style={styles.statLabel}>
              {t("Reports saved", "सहेजी गई रिपोर्ट")}
            </Text>
          </Pressable>

          <Pressable
            style={[styles.statCard, styles.statBlue]}
            onPress={() => router.replace("/medicines")}
          >
            <View style={styles.statTop}>
              <MaterialCommunityIcons name="pill" size={22} color="#60a5fa" />
            </View>
            <Text style={[styles.statNumber, { color: "#60a5fa" }]}>
              {medicineCount ?? "–"}
            </Text>
            <Text style={styles.statLabel}>
              {t("Active medicines", "सक्रिय दवाइयाँ")}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>
          {t("Quick Actions", "त्वरित कार्य")}
        </Text>
        <View style={styles.grid}>
          {actions.map((action) => (
            <Pressable
              key={action.title}
              style={styles.actionCard}
              onPress={
                action.soon
                  ? () => comingSoon(action.title, showHindi)
                  : action.onPress
              }
            >
              <View style={styles.actionTop}>
                {action.icon}
                {action.soon && <SoonBadge hindi={showHindi} />}
              </View>
              <Text style={styles.actionTitle}>{action.title}</Text>
              <Text style={styles.actionSubtitle}>{action.subtitle}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <BottomNav showHindi={showHindi} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f23",
  },
  content: {
    padding: 20,
    paddingBottom: 28,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  greeting: {
    color: "#d1d5db",
    fontSize: 16,
    fontWeight: "600",
  },
  bellDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#ef4444",
    borderWidth: 1.5,
    borderColor: "#0f0f23",
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  langPill: {
    backgroundColor: "#1e1e3f",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  langPillText: {
    color: "#e5e7eb",
    fontSize: 13,
    fontWeight: "700",
  },
  title: {
    color: "#fff",
    fontSize: 32,
    fontWeight: "bold",
    marginTop: 6,
  },
  subtitle: {
    color: "#9ca3af",
    fontSize: 14,
    marginTop: 2,
    marginBottom: 20,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
  },
  statGreen: {
    backgroundColor: "rgba(34, 197, 94, 0.14)",
  },
  statBlue: {
    backgroundColor: "rgba(96, 165, 250, 0.14)",
  },
  statTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statNumber: {
    fontSize: 34,
    fontWeight: "bold",
    marginTop: 8,
  },
  statLabel: {
    color: "#9ca3af",
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  actionCard: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#2d2d5a",
    backgroundColor: "#16162e",
    padding: 16,
    minHeight: 130,
  },
  actionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  actionTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  actionSubtitle: {
    color: "#9ca3af",
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
});
