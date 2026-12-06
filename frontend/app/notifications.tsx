import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomNav from "../components/BottomNav";
import { api } from "../lib/api";
import { authStyles as s } from "../lib/authStyles";
import {
  doseKey,
  DoseSlot,
  dosesForDay,
  formatTime,
  localDateKey,
  Medication,
  missedDoses,
} from "../lib/medication";
import {
  ensurePermission,
  ReminderStatus,
  requestExactAlarms,
  sendTestReminder,
  syncReminders,
} from "../lib/reminders";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export default function NotificationsScreen() {
  const router = useRouter();
  const [showHindi, setShowHindi] = useState(false);
  const [meds, setMeds] = useState<Medication[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<ReminderStatus>("ok");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const t = (en: string, hi: string) => (showHindi ? hi : en);

  const load = useCallback(async () => {
    try {
      const [medsResponse, dosesResponse] = await Promise.all([
        api.get(`${BACKEND_URL}/api/medications`, { timeout: 60000 }),
        api.get(`${BACKEND_URL}/api/doses`, {
          params: { date: localDateKey() },
          timeout: 60000,
        }),
      ]);
      const loaded: Medication[] = medsResponse.data;
      setMeds(loaded);
      setTaken(
        new Set(
          dosesResponse.data.map((d: { medication_id: string; time: string }) =>
            doseKey(d.medication_id, d.time),
          ),
        ),
      );
      setLoadFailed(false);
      setStatus(await syncReminders(loaded));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const markTaken = async (slot: DoseSlot) => {
    const key = doseKey(slot.medication.id, slot.time);
    setTaken((current) => new Set(current).add(key));
    try {
      await api.put(
        `${BACKEND_URL}/api/medications/${slot.medication.id}/doses`,
        { date: localDateKey(), time: slot.time, taken: true },
      );
    } catch {
      setTaken((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
      Alert.alert(
        t("Could not update", "अपडेट नहीं हो सका"),
        t(
          "Please check your internet connection and try again.",
          "कृपया इंटरनेट जाँचें और फिर कोशिश करें।",
        ),
      );
    }
  };

  const turnOn = async () => {
    if (await ensurePermission()) load();
    else Linking.openSettings();
  };

  const allowExact = async () => {
    await requestExactAlarms();
    load();
  };

  const test = async () => {
    const sent = await sendTestReminder();
    Alert.alert(
      sent
        ? t("Test alarm on its way", "टेस्ट अलार्म आ रहा है")
        : t("Notifications are off", "नोटिफिकेशन बंद हैं"),
      sent
        ? t(
            "It will ring in about 5 seconds. You can lock the screen to see how it looks.",
            "यह लगभग 5 सेकंड में बजेगा। देखने के लिए स्क्रीन लॉक कर सकते हैं।",
          )
        : t("Turn notifications on first.", "पहले नोटिफिकेशन चालू करें।"),
    );
  };

  const now = new Date();
  const missed = missedDoses(meds, taken, now);
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const upcoming = dosesForDay(meds, localDateKey(now)).filter(
    (slot) =>
      slot.time >= clock && !taken.has(doseKey(slot.medication.id, slot.time)),
  );

  const doseRow = (slot: DoseSlot, action?: React.ReactNode) => (
    <View key={doseKey(slot.medication.id, slot.time)} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName}>{slot.medication.name}</Text>
        <Text style={styles.rowMeta}>
          {[formatTime(slot.time), slot.medication.dosage]
            .filter(Boolean)
            .join(" • ")}
        </Text>
      </View>
      {action}
    </View>
  );

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable
            hitSlop={10}
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          >
            <Ionicons name="chevron-back" size={26} color="#e5e7eb" />
          </Pressable>
          <Text style={styles.headerTitle}>
            {t("Notifications", "सूचनाएँ")}
          </Text>
          <Pressable
            style={styles.langPill}
            onPress={() => setShowHindi(!showHindi)}
          >
            <Text style={styles.langPillText}>{showHindi ? "EN" : "हि"}</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            style={{ marginTop: 40 }}
            color="#6366f1"
            size="large"
          />
        ) : loadFailed ? (
          <View style={styles.card}>
            <Text style={styles.body}>
              {t(
                "We couldn't load your reminders.",
                "आपके रिमाइंडर लोड नहीं हो सके।",
              )}
            </Text>
            <Pressable
              style={s.secondaryButton}
              onPress={() => {
                setLoading(true);
                load();
              }}
            >
              <Text style={s.secondaryButtonText}>
                {t("Try again", "फिर कोशिश करें")}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.statusRow}>
                <Ionicons
                  name={
                    status === "denied"
                      ? "notifications-off-outline"
                      : "alarm-outline"
                  }
                  size={24}
                  color={status === "ok" ? "#22c55e" : "#f59e0b"}
                />
                <Text style={styles.statusText}>
                  {status === "ok"
                    ? t(
                        "Medicine alarms are on. They ring on the alarm volume, even from the lock screen.",
                        "दवा के अलार्म चालू हैं। ये अलार्म की आवाज़ में बजते हैं, लॉक स्क्रीन पर भी।",
                      )
                    : status === "approximate"
                      ? t(
                          "Alarms are on, but Android may delay them. Allow exact alarms so doses ring on time.",
                          "अलार्म चालू हैं, पर Android इन्हें देर से बजा सकता है। समय पर बजने के लिए सटीक अलार्म की अनुमति दें।",
                        )
                      : t(
                          "Notifications are off, so you won't get medicine alarms.",
                          "नोटिफिकेशन बंद हैं, इसलिए दवा के अलार्म नहीं मिलेंगे।",
                        )}
                </Text>
              </View>
              {status === "denied" && (
                <Pressable style={s.button} onPress={turnOn}>
                  <Text style={s.buttonText}>
                    {t("Turn on notifications", "नोटिफिकेशन चालू करें")}
                  </Text>
                </Pressable>
              )}
              {status === "approximate" && (
                <Pressable style={s.button} onPress={allowExact}>
                  <Text style={s.buttonText}>
                    {t("Allow exact alarms", "सटीक अलार्म की अनुमति दें")}
                  </Text>
                </Pressable>
              )}
              <Pressable style={s.secondaryButton} onPress={test}>
                <Text style={s.secondaryButtonText}>
                  {t("Send a test alarm", "टेस्ट अलार्म भेजें")}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>
              {t("Missed today", "आज छूटी हुई")}
            </Text>
            {missed.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.body}>
                  {t(
                    "No missed doses. Nice work.",
                    "कोई खुराक नहीं छूटी। बढ़िया!",
                  )}
                </Text>
              </View>
            ) : (
              missed.map((slot) =>
                doseRow(
                  slot,
                  <Pressable
                    style={styles.takenButton}
                    onPress={() => markTaken(slot)}
                  >
                    <Text style={styles.takenButtonText}>
                      {t("Mark taken", "ली ली")}
                    </Text>
                  </Pressable>,
                ),
              )
            )}

            <Text style={styles.sectionTitle}>
              {t("Coming up today", "आज आगे")}
            </Text>
            {upcoming.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.body}>
                  {t(
                    "No more doses scheduled for today.",
                    "आज के लिए कोई और खुराक तय नहीं है।",
                  )}
                </Text>
              </View>
            ) : (
              upcoming.map((slot) =>
                doseRow(
                  slot,
                  <Ionicons name="alarm-outline" size={20} color="#9ca3af" />,
                ),
              )
            )}

            <Pressable
              style={s.secondaryButton}
              onPress={() => router.replace("/medicines")}
            >
              <Text style={s.secondaryButtonText}>
                {t("Manage medicines", "दवाइयाँ प्रबंधित करें")}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <BottomNav showHindi={showHindi} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 32,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  headerTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 26,
    fontWeight: "bold",
  },
  langPill: {
    backgroundColor: "#1e1e3f",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  langPillText: {
    color: "#e5e7eb",
    fontSize: 13,
    fontWeight: "700",
  },
  card: {
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    gap: 8,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  statusText: {
    flex: 1,
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
  },
  body: {
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 12,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  rowName: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  rowMeta: {
    color: "#9ca3af",
    fontSize: 13,
    marginTop: 2,
  },
  takenButton: {
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  takenButtonText: {
    color: "#22c55e",
    fontSize: 13,
    fontWeight: "700",
  },
});
