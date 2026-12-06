import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { authStyles as s } from "../lib/authStyles";
import {
  DURATION_CHOICES,
  formatDate,
  formatTime,
  Medication,
  TIME_PRESETS,
} from "../lib/medication";

export interface MedicationFormValues {
  name: string;
  dosage: string;
  instructions: string;
  times: string[];
  duration: number | null | "keep"; // days from today; null = ongoing; "keep" = leave the end date alone
}

export default function MedicationForm({
  visible,
  initial,
  showHindi,
  busy,
  onClose,
  onSave,
  onToggleActive,
  onDelete,
}: {
  visible: boolean;
  initial: Medication | null;
  showHindi: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (values: MedicationFormValues) => void;
  onToggleActive: () => void;
  onDelete: () => void;
}) {
  const t = (en: string, hi: string) => (showHindi ? hi : en);

  const [name, setName] = useState("");
  const [dosage, setDosage] = useState("");
  const [instructions, setInstructions] = useState("");
  const [times, setTimes] = useState<string[]>([]);
  const [duration, setDuration] = useState<number | null | "keep">(null);

  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? "");
    setDosage(initial?.dosage ?? "");
    setInstructions(initial?.instructions ?? "");
    setTimes(initial?.times ?? ["08:00"]);
    setDuration(initial ? "keep" : null);
  }, [visible, initial]);

  const toggleTime = (time: string) =>
    setTimes((current) =>
      current.includes(time)
        ? current.filter((x) => x !== time)
        : [...current, time].sort(),
    );

  // Times that came from a prescription may not match a preset; keep them selectable
  const timeOptions = [
    ...TIME_PRESETS.map((p) => p.time),
    ...times.filter((time) => !TIME_PRESETS.some((p) => p.time === time)),
  ].sort();

  const label = (time: string) => {
    const preset = TIME_PRESETS.find((p) => p.time === time);
    return preset
      ? `${showHindi ? preset.hi : preset.en} · ${formatTime(time)}`
      : formatTime(time);
  };

  const durationLabel = (days: number | null) =>
    days === null ? t("Ongoing", "लगातार") : t(`${days} days`, `${days} दिन`);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.header}>
              <Text style={styles.title}>
                {initial
                  ? t("Edit medicine", "दवा बदलें")
                  : t("Add medicine", "दवा जोड़ें")}
              </Text>
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={26} color="#e5e7eb" />
              </Pressable>
            </View>

            <Text style={s.label}>{t("Medicine name", "दवा का नाम")}</Text>
            <TextInput
              style={s.input}
              value={name}
              onChangeText={setName}
              placeholder="Paracetamol"
              placeholderTextColor="#6b7280"
              maxLength={100}
            />

            <Text style={s.label}>{t("Dose", "मात्रा")}</Text>
            <TextInput
              style={s.input}
              value={dosage}
              onChangeText={setDosage}
              placeholder="500 mg"
              placeholderTextColor="#6b7280"
              maxLength={100}
            />

            <Text style={s.label}>
              {t("Instructions (optional)", "निर्देश (वैकल्पिक)")}
            </Text>
            <TextInput
              style={s.input}
              value={instructions}
              onChangeText={setInstructions}
              placeholder={t("After food", "खाने के बाद")}
              placeholderTextColor="#6b7280"
              maxLength={200}
            />

            <Text style={s.label}>
              {t("Reminder times", "याद दिलाने का समय")}
            </Text>
            <View style={styles.chips}>
              {timeOptions.map((time) => {
                const on = times.includes(time);
                return (
                  <Pressable
                    key={time}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => toggleTime(time)}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>
                      {label(time)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.hint}>
              {times.length === 0
                ? t(
                    "No times selected: this will be listed as 'as needed' with no reminders.",
                    "कोई समय नहीं चुना: यह 'ज़रूरत पड़ने पर' की दवा होगी और याद नहीं दिलाई जाएगी।",
                  )
                : t(
                    "You'll get a reminder at each selected time.",
                    "चुने हुए हर समय पर याद दिलाया जाएगा।",
                  )}
            </Text>

            <Text style={s.label}>{t("How long?", "कितने दिन?")}</Text>
            <View style={styles.chips}>
              {initial && (
                <Pressable
                  style={[styles.chip, duration === "keep" && styles.chipOn]}
                  onPress={() => setDuration("keep")}
                >
                  <Text
                    style={[
                      styles.chipText,
                      duration === "keep" && styles.chipTextOn,
                    ]}
                  >
                    {initial.end_date
                      ? t(
                          `Until ${formatDate(initial.end_date)}`,
                          `${formatDate(initial.end_date)} तक`,
                        )
                      : t("Keep ongoing", "लगातार रखें")}
                  </Text>
                </Pressable>
              )}
              {DURATION_CHOICES.map((days) => (
                <Pressable
                  key={String(days)}
                  style={[styles.chip, duration === days && styles.chipOn]}
                  onPress={() => setDuration(days)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      duration === days && styles.chipTextOn,
                    ]}
                  >
                    {durationLabel(days)}
                  </Text>
                </Pressable>
              ))}
            </View>
            {initial && duration !== "keep" && (
              <Text style={s.hint}>
                {t("Counted from today.", "आज से गिना जाएगा।")}
              </Text>
            )}

            <Pressable
              style={[s.button, (!name.trim() || busy) && s.buttonDisabled]}
              onPress={() =>
                onSave({
                  name: name.trim(),
                  dosage: dosage.trim(),
                  instructions: instructions.trim(),
                  times,
                  duration,
                })
              }
              disabled={!name.trim() || busy}
            >
              <Text style={s.buttonText}>{t("Save", "सहेजें")}</Text>
            </Pressable>

            {initial && (
              <>
                <Pressable
                  style={s.secondaryButton}
                  onPress={onToggleActive}
                  disabled={busy}
                >
                  <Text style={s.secondaryButtonText}>
                    {initial.active
                      ? t("Stop this medicine", "यह दवा बंद करें")
                      : t("Resume this medicine", "यह दवा फिर शुरू करें")}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.deleteButton}
                  onPress={onDelete}
                  disabled={busy}
                >
                  <Ionicons name="trash-outline" size={18} color="#ef4444" />
                  <Text style={styles.deleteText}>{t("Delete", "हटाएं")}</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 24,
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  title: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    backgroundColor: "#1e1e3f",
    borderWidth: 1,
    borderColor: "#2d2d5a",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipOn: {
    backgroundColor: "#6366f1",
    borderColor: "#6366f1",
  },
  chipText: {
    color: "#9ca3af",
    fontSize: 13,
    fontWeight: "600",
  },
  chipTextOn: {
    color: "#fff",
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#ef4444",
    borderRadius: 12,
    padding: 14,
  },
  deleteText: {
    color: "#ef4444",
    fontSize: 15,
    fontWeight: "600",
  },
});
