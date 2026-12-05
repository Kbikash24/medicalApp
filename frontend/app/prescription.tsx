import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PrescriptionView from "../components/PrescriptionView";
import { api } from "../lib/api";
import { authStyles as s } from "../lib/authStyles";
import {
  pickCameraBase64,
  pickGalleryBase64,
  pickPdfBase64,
} from "../lib/pickFile";
import { AnalyzedPrescription, SavedPrescription } from "../lib/prescription";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

type Mode = "home" | "loading" | "result";

function errorMessage(error: any): string {
  if (error?.code === "ECONNABORTED") {
    return "The request timed out. Please check your connection and try again.";
  }
  if (error?.code === "ERR_NETWORK" || (error?.request && !error?.response)) {
    return "Cannot reach the server. Please check your internet connection.";
  }
  return (
    error?.response?.data?.detail ||
    (error?.response
      ? `Server error: ${error.response.status}`
      : "Something went wrong. Please try again.")
  );
}

export default function PrescriptionScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("home");
  const [showHindi, setShowHindi] = useState(false);
  const [current, setCurrent] = useState<AnalyzedPrescription | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedPrescription[]>([]);
  const [busy, setBusy] = useState(false);

  const t = (en: string, hi: string) => (showHindi ? hi : en);

  const loadSaved = useCallback(async () => {
    try {
      const { data } = await api.get(`${BACKEND_URL}/api/prescriptions`, {
        timeout: 60000,
      });
      setSaved(data);
    } catch {
      // The list is secondary; scanning still works without it
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSaved();
    }, [loadSaved]),
  );

  const analyze = async (getBase64: () => Promise<string | null>) => {
    if (mode === "loading") return;
    try {
      const base64 = await getBase64();
      if (!base64) return;

      setMode("loading");
      const { data } = await api.post(
        `${BACKEND_URL}/api/analyze-prescription`,
        { file_base64: base64, language: showHindi ? "hindi" : "english" },
        { timeout: 180000 },
      );
      setCurrent(data);
      setSavedId(null);
      setMode("result");
    } catch (error: any) {
      Alert.alert("Could not read the prescription", errorMessage(error));
      setMode("home");
    }
  };

  const save = async () => {
    if (!current || busy) return;
    setBusy(true);
    try {
      await api.post(`${BACKEND_URL}/api/save-prescription`, current, {
        timeout: 60000,
      });
      await loadSaved();
      setMode("home");
      Alert.alert("Saved", "Prescription saved to your account.");
    } catch (error: any) {
      Alert.alert("Could not save", errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!savedId) return;
    Alert.alert("Delete prescription?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await api.delete(`${BACKEND_URL}/api/prescriptions/${savedId}`);
            await loadSaved();
            setMode("home");
          } catch (error: any) {
            Alert.alert("Could not delete", errorMessage(error));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const options = [
    {
      icon: "camera" as const,
      color: "#6366f1",
      title: t("Scan with Camera", "कैमरा से स्कैन करें"),
      subtitle: t("Take a photo of the prescription", "पर्चे की फोटो लें"),
      pick: pickCameraBase64,
    },
    {
      icon: "images" as const,
      color: "#8b5cf6",
      title: t("Choose from Gallery", "गैलरी से चुनें"),
      subtitle: t("Upload a saved photo", "सहेजी हुई फोटो अपलोड करें"),
      pick: pickGalleryBase64,
    },
    {
      icon: "document-text" as const,
      color: "#ec4899",
      title: t("Upload a PDF", "PDF अपलोड करें"),
      subtitle: t("The first 5 pages are read", "पहले 5 पेज पढ़े जाएँगे"),
      pick: pickPdfBase64,
    },
  ];

  const header = (
    <View style={styles.header}>
      <Pressable
        style={styles.backButton}
        onPress={() => (mode === "result" ? setMode("home") : router.back())}
      >
        <Ionicons name="arrow-back" size={24} color="#fff" />
      </Pressable>
      <Text style={styles.headerTitle}>{t("Prescription", "पर्चा")}</Text>
      <Pressable
        style={styles.langPill}
        onPress={() => setShowHindi(!showHindi)}
      >
        <Text style={styles.langPillText}>{showHindi ? "EN" : "हि"}</Text>
      </Pressable>
    </View>
  );

  if (mode === "loading") {
    return (
      <SafeAreaView style={s.container}>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingTitle}>
            {t("Reading your prescription...", "आपका पर्चा पढ़ा जा रहा है...")}
          </Text>
          <Text style={styles.loadingSub}>
            {t("This may take a few seconds", "इसमें कुछ सेकंड लग सकते हैं")}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (mode === "result" && current) {
    return (
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={styles.content}>
          {header}
          <PrescriptionView data={current} showHindi={showHindi} />

          {savedId ? (
            <Pressable
              style={[styles.deleteButton, busy && s.buttonDisabled]}
              onPress={remove}
              disabled={busy}
            >
              <Ionicons name="trash-outline" size={20} color="#ef4444" />
              <Text style={styles.deleteText}>{t("Delete", "हटाएं")}</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[s.button, busy && s.buttonDisabled]}
              onPress={save}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={s.buttonText}>
                  {t("Save prescription", "पर्चा सहेजें")}
                </Text>
              )}
            </Pressable>
          )}
          <Pressable style={s.secondaryButton} onPress={() => setMode("home")}>
            <Text style={s.secondaryButtonText}>
              {t("Scan another", "दूसरा स्कैन करें")}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {header}
        <Text style={styles.intro}>
          {t(
            "Scan a prescription to see each medicine, its dose and timing in simple language.",
            "पर्चा स्कैन करें और हर दवा, उसकी मात्रा और समय आसान भाषा में देखें।",
          )}
        </Text>

        {options.map((option) => (
          <Pressable
            key={option.title}
            style={styles.option}
            onPress={() => analyze(option.pick)}
          >
            <View
              style={[styles.optionIcon, { backgroundColor: option.color }]}
            >
              <Ionicons name={option.icon} size={28} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle}>{option.title}</Text>
              <Text style={styles.optionSub}>{option.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={option.color} />
          </Pressable>
        ))}

        <Text style={styles.sectionTitle}>
          {t("Saved prescriptions", "सहेजे गए पर्चे")}
        </Text>
        {saved.length === 0 ? (
          <Text style={styles.empty}>
            {t("Nothing saved yet.", "अभी कुछ सहेजा नहीं गया है।")}
          </Text>
        ) : (
          saved.map((item) => (
            <Pressable
              key={item.id}
              style={styles.savedCard}
              onPress={() => {
                setCurrent(item.prescription_data);
                setSavedId(item.id);
                setMode("result");
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.savedTitle} numberOfLines={1}>
                  {item.prescription_data.title}
                </Text>
                <Text style={styles.savedMeta}>
                  {item.prescription_data.medicines.length}{" "}
                  {t("medicines", "दवाइयाँ")} •{" "}
                  {new Date(item.saved_at).toLocaleDateString()}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#9ca3af" />
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#1e1e3f",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    color: "#fff",
    fontSize: 20,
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
  intro: {
    color: "#9ca3af",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 16,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#1e1e3f",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  optionIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  optionTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  optionSub: {
    color: "#9ca3af",
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 10,
  },
  empty: {
    color: "#6b7280",
    fontSize: 14,
  },
  savedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  savedTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  savedMeta: {
    color: "#9ca3af",
    fontSize: 12,
    marginTop: 3,
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  loadingTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "600",
    marginTop: 24,
    textAlign: "center",
  },
  loadingSub: {
    color: "#9ca3af",
    fontSize: 15,
    marginTop: 8,
    textAlign: "center",
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#ef4444",
    borderRadius: 12,
    padding: 16,
  },
  deleteText: {
    color: "#ef4444",
    fontSize: 16,
    fontWeight: "600",
  },
});
