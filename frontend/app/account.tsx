import { useAuth, useUser } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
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
import { api } from "../lib/api";
import BottomNav from "../components/BottomNav";
import { authStyles as s } from "../lib/authStyles";
import { consentKey } from "../lib/consent";
import { legal } from "../lib/legal";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export default function AccountScreen() {
  const router = useRouter();
  const { signOut, userId } = useAuth();
  const { user } = useUser();
  const [busy, setBusy] = useState(false);

  const identifier =
    user?.primaryEmailAddress?.emailAddress ??
    user?.primaryPhoneNumber?.phoneNumber ??
    "";

  const deleteEverything = async () => {
    setBusy(true);
    try {
      await api.delete(`${BACKEND_URL}/api/account`, { timeout: 60000 });
    } catch {
      Alert.alert(
        "Could not delete your data",
        "Please check your connection and try again.",
      );
      setBusy(false);
      return;
    }

    try {
      if (userId) await AsyncStorage.removeItem(consentKey(userId));
      await user?.delete();
    } catch {
      Alert.alert(
        "Reports deleted",
        "Your saved reports were deleted, but we couldn't remove your sign-in account. Please try again.",
      );
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      "Delete account?",
      "This permanently deletes all your saved reports and your account. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: deleteEverything,
        },
      ],
    );
  };

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() => router.replace("/")}
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </Pressable>
          <Text style={styles.headerTitle}>Account</Text>
          <View style={{ width: 44 }} />
        </View>

        {identifier !== "" && (
          <View style={styles.card}>
            <Text style={styles.label}>Signed in as</Text>
            <Text style={styles.value}>{identifier}</Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>Privacy and disclaimer</Text>
        {legal.en.points.map((point) => (
          <View key={point.heading} style={styles.card}>
            <Text style={styles.cardHeading}>{point.heading}</Text>
            <Text style={styles.cardBody}>{point.body}</Text>
          </View>
        ))}

        <Pressable style={s.secondaryButton} onPress={() => signOut()}>
          <Text style={s.secondaryButtonText}>Sign out</Text>
        </Pressable>

        <Pressable
          style={[styles.deleteButton, busy && s.buttonDisabled]}
          onPress={confirmDelete}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#ef4444" />
          ) : (
            <>
              <Ionicons name="trash-outline" size={20} color="#ef4444" />
              <Text style={styles.deleteText}>Delete my account and data</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
      <BottomNav />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 24,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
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
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 8,
  },
  card: {
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 16,
  },
  label: {
    color: "#9ca3af",
    fontSize: 13,
    marginBottom: 4,
  },
  value: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  cardHeading: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 6,
  },
  cardBody: {
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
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
    marginTop: 4,
  },
  deleteText: {
    color: "#ef4444",
    fontSize: 16,
    fontWeight: "600",
  },
});
