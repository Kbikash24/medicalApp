import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomNav from "../components/BottomNav";
import MedicationForm, {
  MedicationFormValues,
} from "../components/MedicationForm";
import { api } from "../lib/api";
import { authStyles as s } from "../lib/authStyles";
import {
  addDays,
  courseState,
  doseKey,
  DoseSlot,
  dosesForDay,
  formatDate,
  formatTime,
  localDateKey,
  Medication,
} from "../lib/medication";
import { SavedPrescription } from "../lib/prescription";
import {
  ReminderStatus,
  requestExactAlarms,
  syncReminders,
} from "../lib/reminders";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

function errorMessage(error: any): string {
  if (error?.code === "ERR_NETWORK" || (error?.request && !error?.response)) {
    return "Cannot reach the server. Please check your internet connection.";
  }
  const detail = error?.response?.data?.detail;
  return typeof detail === "string"
    ? detail
    : "Something went wrong. Please try again.";
}

export default function MedicinesScreen() {
  const [showHindi, setShowHindi] = useState(false);
  const [meds, setMeds] = useState<Medication[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus>("ok");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Medication | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [prescriptions, setPrescriptions] = useState<SavedPrescription[]>([]);
  const [busy, setBusy] = useState(false);

  const t = (en: string, hi: string) => (showHindi ? hi : en);
  const today = localDateKey();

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
      setReminderStatus(await syncReminders(loaded));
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

  const toggleDose = async (slot: DoseSlot) => {
    const key = doseKey(slot.medication.id, slot.time);
    const nowTaken = !taken.has(key);
    const apply = (value: boolean) =>
      setTaken((current) => {
        const next = new Set(current);
        if (value) next.add(key);
        else next.delete(key);
        return next;
      });

    apply(nowTaken);
    try {
      await api.put(
        `${BACKEND_URL}/api/medications/${slot.medication.id}/doses`,
        {
          date: today,
          time: slot.time,
          taken: nowTaken,
        },
      );
    } catch (error) {
      apply(!nowTaken);
      Alert.alert(
        t("Could not update", "अपडेट नहीं हो सका"),
        errorMessage(error),
      );
    }
  };

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (med: Medication) => {
    setEditing(med);
    setFormOpen(true);
  };

  const saveMedicine = async (values: MedicationFormValues) => {
    setBusy(true);
    try {
      const fields = {
        name: values.name,
        dosage: values.dosage,
        instructions: values.instructions,
        times: values.times,
      };
      if (editing) {
        const end =
          values.duration === "keep"
            ? {}
            : {
                end_date:
                  values.duration === null
                    ? null
                    : addDays(today, values.duration - 1),
              };
        await api.patch(`${BACKEND_URL}/api/medications/${editing.id}`, {
          ...fields,
          ...end,
        });
      } else {
        await api.post(`${BACKEND_URL}/api/medications`, {
          ...fields,
          start_date: today,
          duration_days:
            typeof values.duration === "number" ? values.duration : undefined,
        });
      }
      setFormOpen(false);
      await load();
    } catch (error) {
      Alert.alert(
        t("Could not save", "सहेजा नहीं जा सका"),
        errorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await api.patch(`${BACKEND_URL}/api/medications/${editing.id}`, {
        active: !editing.active,
      });
      setFormOpen(false);
      await load();
    } catch (error) {
      Alert.alert(
        t("Could not update", "अपडेट नहीं हो सका"),
        errorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteMedicine = () => {
    if (!editing) return;
    Alert.alert(
      t("Delete this medicine?", "यह दवा हटाएं?"),
      t(
        "Its dose history is deleted too. This cannot be undone.",
        "इसका रिकॉर्ड भी हट जाएगा। इसे वापस नहीं किया जा सकता।",
      ),
      [
        { text: t("Cancel", "रद्द करें"), style: "cancel" },
        {
          text: t("Delete", "हटाएं"),
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await api.delete(`${BACKEND_URL}/api/medications/${editing.id}`);
              setFormOpen(false);
              await load();
            } catch (error) {
              Alert.alert(
                t("Could not delete", "हटाया नहीं जा सका"),
                errorMessage(error),
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const openImport = async () => {
    setImportOpen(true);
    try {
      const { data } = await api.get(`${BACKEND_URL}/api/prescriptions`, {
        timeout: 60000,
      });
      setPrescriptions(data);
    } catch (error) {
      setImportOpen(false);
      Alert.alert(
        t("Could not load prescriptions", "पर्चे लोड नहीं हो सके"),
        errorMessage(error),
      );
    }
  };

  const importPrescription = async (prescription: SavedPrescription) => {
    setImportOpen(false);
    setBusy(true);
    try {
      const { data } = await api.post(
        `${BACKEND_URL}/api/medications/from-prescription/${prescription.id}`,
        { start_date: today },
      );
      await load();
      Alert.alert(
        data.length
          ? t(
              `Added ${data.length} medicines`,
              `${data.length} दवाइयाँ जोड़ी गईं`,
            )
          : t("Already added", "पहले से जोड़ी जा चुकी हैं"),
        data.length
          ? t(
              "Please check the times and duration against your prescription, and edit if needed.",
              "कृपया समय और अवधि अपने पर्चे से मिला लें, ज़रूरत हो तो बदलें।",
            )
          : t(
              "Every medicine from this prescription is already in your list.",
              "इस पर्चे की सभी दवाइयाँ आपकी सूची में हैं।",
            ),
      );
    } catch (error) {
      Alert.alert(t("Could not add", "जोड़ा नहीं जा सका"), errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const slots = dosesForDay(meds, today);
  const takenCount = slots.filter((slot) =>
    taken.has(doseKey(slot.medication.id, slot.time)),
  ).length;
  const asNeeded = meds.filter(
    (m) => courseState(m, today) === "current" && m.times.length === 0,
  );

  const courseText = (med: Medication) => {
    const state = courseState(med, today);
    if (state === "stopped") return t("Stopped", "बंद");
    if (state === "ended")
      return t(
        `Ended ${formatDate(med.end_date!)}`,
        `${formatDate(med.end_date!)} को खत्म`,
      );
    if (state === "upcoming")
      return t(
        `Starts ${formatDate(med.start_date)}`,
        `${formatDate(med.start_date)} से शुरू`,
      );
    return med.end_date
      ? t(`Until ${formatDate(med.end_date)}`, `${formatDate(med.end_date)} तक`)
      : t("Ongoing", "लगातार");
  };

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t("Medicines", "दवाइयाँ")}</Text>
          <Pressable
            style={styles.langPill}
            onPress={() => setShowHindi(!showHindi)}
          >
            <Text style={styles.langPillText}>{showHindi ? "EN" : "हि"}</Text>
          </Pressable>
        </View>

        <View style={styles.note}>
          <Ionicons name="information-circle" size={18} color="#f59e0b" />
          <Text style={styles.noteText}>
            {t(
              "Reminders help you remember. They are not medical advice; follow your doctor's instructions.",
              "रिमाइंडर याद रखने में मदद करते हैं। ये चिकित्सीय सलाह नहीं हैं; अपने डॉक्टर के निर्देश मानें।",
            )}
          </Text>
        </View>

        {reminderStatus === "denied" && (
          <Pressable
            style={styles.warning}
            onPress={() => Linking.openSettings()}
          >
            <Ionicons
              name="notifications-off-outline"
              size={20}
              color="#f87171"
            />
            <Text style={styles.warningText}>
              {t(
                "Notifications are off, so you won't get reminders. Tap to open settings.",
                "नोटिफिकेशन बंद हैं, इसलिए रिमाइंडर नहीं मिलेंगे। सेटिंग खोलने के लिए छुएँ।",
              )}
            </Text>
          </Pressable>
        )}

        {reminderStatus === "approximate" && (
          <Pressable
            style={styles.warning}
            onPress={() => requestExactAlarms().then(load)}
          >
            <Ionicons name="alarm-outline" size={20} color="#f87171" />
            <Text style={styles.warningText}>
              {t(
                "Android may delay your alarms. Tap to allow exact alarms so doses ring on time.",
                "Android आपके अलार्म देर से बजा सकता है। समय पर बजने के लिए छुएँ और सटीक अलार्म की अनुमति दें।",
              )}
            </Text>
          </Pressable>
        )}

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
                "We couldn't load your medicines.",
                "आपकी दवाइयाँ लोड नहीं हो सकीं।",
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
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>{t("Today", "आज")}</Text>
              {slots.length > 0 && (
                <Text style={styles.progress}>
                  {takenCount}/{slots.length} {t("taken", "ली गईं")}
                </Text>
              )}
            </View>

            {slots.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.body}>
                  {t(
                    "No doses scheduled for today.",
                    "आज के लिए कोई खुराक तय नहीं है।",
                  )}
                </Text>
              </View>
            ) : (
              slots.map((slot) => {
                const done = taken.has(doseKey(slot.medication.id, slot.time));
                return (
                  <Pressable
                    key={doseKey(slot.medication.id, slot.time)}
                    style={[styles.doseRow, done && styles.doseRowDone]}
                    onPress={() => toggleDose(slot)}
                  >
                    <Ionicons
                      name={done ? "checkmark-circle" : "ellipse-outline"}
                      size={28}
                      color={done ? "#22c55e" : "#9ca3af"}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.doseName, done && styles.doseNameDone]}
                      >
                        {slot.medication.name}
                      </Text>
                      <Text style={styles.doseMeta}>
                        {[slot.medication.dosage, slot.medication.instructions]
                          .filter(Boolean)
                          .join(" • ")}
                      </Text>
                    </View>
                    <Text style={styles.doseTime}>{formatTime(slot.time)}</Text>
                  </Pressable>
                );
              })
            )}

            {asNeeded.length > 0 && (
              <Text style={styles.asNeeded}>
                {t("As needed: ", "ज़रूरत पड़ने पर: ")}
                {asNeeded.map((m) => m.name).join(", ")}
              </Text>
            )}

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>
                {t("My medicines", "मेरी दवाइयाँ")}
              </Text>
            </View>

            {meds.length === 0 && (
              <View style={styles.card}>
                <Text style={styles.body}>
                  {t(
                    "Nothing here yet. Add a medicine, or import one from a saved prescription.",
                    "अभी कुछ नहीं है। दवा जोड़ें, या सहेजे हुए पर्चे से लाएँ।",
                  )}
                </Text>
              </View>
            )}

            {meds.map((med) => {
              const state = courseState(med, today);
              return (
                <Pressable
                  key={med.id}
                  style={[styles.card, state !== "current" && styles.cardMuted]}
                  onPress={() => openEdit(med)}
                >
                  <View style={styles.medHeader}>
                    <Text style={styles.medName}>{med.name}</Text>
                    <Text
                      style={[
                        styles.course,
                        state === "current"
                          ? styles.courseOn
                          : styles.courseOff,
                      ]}
                    >
                      {courseText(med)}
                    </Text>
                  </View>
                  {!!med.dosage && (
                    <Text style={styles.body}>{med.dosage}</Text>
                  )}
                  <View style={styles.timeChips}>
                    {med.times.length === 0 ? (
                      <Text style={styles.doseMeta}>
                        {t("As needed", "ज़रूरत पड़ने पर")}
                      </Text>
                    ) : (
                      med.times.map((time) => (
                        <View key={time} style={styles.timeChip}>
                          <Text style={styles.timeChipText}>
                            {formatTime(time)}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                </Pressable>
              );
            })}

            <Pressable
              style={[s.button, busy && s.buttonDisabled]}
              onPress={openAdd}
              disabled={busy}
            >
              <Text style={s.buttonText}>
                {t("Add medicine", "दवा जोड़ें")}
              </Text>
            </Pressable>
            <Pressable
              style={s.secondaryButton}
              onPress={openImport}
              disabled={busy}
            >
              <Text style={s.secondaryButtonText}>
                {t("Import from a prescription", "पर्चे से लाएँ")}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <BottomNav showHindi={showHindi} />

      <MedicationForm
        visible={formOpen}
        initial={editing}
        showHindi={showHindi}
        busy={busy}
        onClose={() => setFormOpen(false)}
        onSave={saveMedicine}
        onToggleActive={toggleActive}
        onDelete={deleteMedicine}
      />

      <Modal
        visible={importOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setImportOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setImportOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sectionTitle}>
              {t("Choose a prescription", "पर्चा चुनें")}
            </Text>
            {prescriptions.length === 0 ? (
              <Text style={styles.body}>
                {t(
                  "No saved prescriptions yet. Scan one from Home first.",
                  "अभी कोई सहेजा हुआ पर्चा नहीं है। पहले होम से स्कैन करें।",
                )}
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {prescriptions.map((item) => (
                  <Pressable
                    key={item.id}
                    style={styles.pickRow}
                    onPress={() => importPrescription(item)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.doseName} numberOfLines={1}>
                        {item.prescription_data.title}
                      </Text>
                      <Text style={styles.doseMeta}>
                        {item.prescription_data.medicines.length}{" "}
                        {t("medicines", "दवाइयाँ")} •{" "}
                        {new Date(item.saved_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#9ca3af"
                    />
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <Pressable
              style={s.secondaryButton}
              onPress={() => setImportOpen(false)}
            >
              <Text style={s.secondaryButtonText}>
                {t("Cancel", "रद्द करें")}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 28,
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
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  noteText: {
    flex: 1,
    color: "#fcd34d",
    fontSize: 12,
    lineHeight: 18,
  },
  warning: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  warningText: {
    flex: 1,
    color: "#fca5a5",
    fontSize: 13,
    lineHeight: 19,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    marginBottom: 10,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  progress: {
    color: "#22c55e",
    fontSize: 14,
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  cardMuted: {
    opacity: 0.6,
  },
  body: {
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
  },
  doseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  doseRowDone: {
    backgroundColor: "rgba(34, 197, 94, 0.1)",
  },
  doseName: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  doseNameDone: {
    textDecorationLine: "line-through",
    color: "#9ca3af",
  },
  doseMeta: {
    color: "#9ca3af",
    fontSize: 13,
    marginTop: 2,
  },
  doseTime: {
    color: "#c7d2fe",
    fontSize: 14,
    fontWeight: "700",
  },
  asNeeded: {
    color: "#9ca3af",
    fontSize: 13,
    marginBottom: 4,
  },
  medHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  medName: {
    flex: 1,
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  course: {
    fontSize: 12,
    fontWeight: "700",
  },
  courseOn: {
    color: "#22c55e",
  },
  courseOff: {
    color: "#9ca3af",
  },
  timeChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  timeChip: {
    backgroundColor: "rgba(99, 102, 241, 0.2)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  timeChipText: {
    color: "#c7d2fe",
    fontSize: 13,
    fontWeight: "600",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#16162e",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 8,
  },
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1e1e3f",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
});
