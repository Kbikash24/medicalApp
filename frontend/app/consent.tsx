import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CONSENT_VERSION, consentKey, useConsent } from "../lib/consent";
import { api } from "../lib/api";
import { legal } from "../lib/legal";
import { authStyles as s } from "../lib/authStyles";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export default function ConsentScreen() {
  const { markAccepted } = useConsent();
  const { signOut, userId } = useAuth();

  const [showHindi, setShowHindi] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = showHindi ? legal.hi : legal.en;

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post(
        `${BACKEND_URL}/api/consent`,
        { version: CONSENT_VERSION },
        { timeout: 60000 },
      );
      if (userId) await AsyncStorage.setItem(consentKey(userId), "1");
      markAccepted();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.langRow}>
          {(["en", "hi"] as const).map((l) => (
            <Pressable
              key={l}
              style={[
                styles.langButton,
                (l === "hi") === showHindi && styles.langButtonActive,
              ]}
              onPress={() => setShowHindi(l === "hi")}
            >
              <Text
                style={[
                  styles.langText,
                  (l === "hi") === showHindi && styles.langTextActive,
                ]}
              >
                {l === "en" ? "English" : "हिंदी"}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.title}>{t.title}</Text>
        <Text style={s.subtitle}>{t.intro}</Text>

        {t.points.map((point) => (
          <View key={point.heading} style={styles.card}>
            <Text style={styles.cardHeading}>{point.heading}</Text>
            <Text style={styles.cardBody}>{point.body}</Text>
          </View>
        ))}

        <Pressable style={styles.agreeRow} onPress={() => setAgreed(!agreed)}>
          <Ionicons
            name={agreed ? "checkbox" : "square-outline"}
            size={26}
            color={agreed ? "#6366f1" : "#9ca3af"}
          />
          <Text style={styles.agreeText}>{t.agree}</Text>
        </Pressable>

        {error && <Text style={s.error}>{error}</Text>}

        <Pressable
          style={[s.button, (!agreed || busy) && s.buttonDisabled]}
          onPress={accept}
          disabled={!agreed || busy}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.buttonText}>{t.accept}</Text>
          )}
        </Pressable>
        <Pressable style={s.secondaryButton} onPress={() => signOut()}>
          <Text style={s.secondaryButtonText}>{t.decline}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 24,
    gap: 12,
  },
  langRow: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: "#1e1e3f",
    borderRadius: 12,
    padding: 4,
    marginBottom: 8,
  },
  langButton: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  langButtonActive: {
    backgroundColor: "#6366f1",
  },
  langText: {
    color: "#9ca3af",
    fontWeight: "600",
  },
  langTextActive: {
    color: "#fff",
  },
  card: {
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 16,
  },
  cardHeading: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
  },
  cardBody: {
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
  },
  agreeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
  },
  agreeText: {
    flex: 1,
    color: "#e5e7eb",
    fontSize: 15,
  },
});
