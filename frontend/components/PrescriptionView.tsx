import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { AnalyzedPrescription } from "../lib/prescription";
import DisclaimerBanner from "./DisclaimerBanner";

export default function PrescriptionView({
  data,
  showHindi,
}: {
  data: AnalyzedPrescription;
  showHindi: boolean;
}) {
  const t = (en: string, hi: string) => (showHindi ? hi : en);
  const summary = showHindi ? data.hindi_summary || data.summary : data.summary;
  const instructions = showHindi
    ? data.hindi_instructions?.length
      ? data.hindi_instructions
      : data.general_instructions
    : data.general_instructions;

  return (
    <View>
      <Text style={styles.title}>{data.title}</Text>

      {(data.doctor_name || data.prescription_date || data.diagnosis) && (
        <View style={styles.card}>
          {data.doctor_name && (
            <Text style={styles.metaLine}>
              {t("Doctor", "डॉक्टर")}:{" "}
              <Text style={styles.metaValue}>{data.doctor_name}</Text>
            </Text>
          )}
          {data.prescription_date && (
            <Text style={styles.metaLine}>
              {t("Date", "तारीख")}:{" "}
              <Text style={styles.metaValue}>{data.prescription_date}</Text>
            </Text>
          )}
          {data.diagnosis && (
            <Text style={styles.metaLine}>
              {t("Diagnosis", "निदान")}:{" "}
              <Text style={styles.metaValue}>{data.diagnosis}</Text>
            </Text>
          )}
        </View>
      )}

      <DisclaimerBanner showHindi={showHindi} />
      <View style={styles.confirmBox}>
        <Ionicons name="shield-checkmark-outline" size={20} color="#60a5fa" />
        <Text style={styles.confirmText}>
          {t(
            "Always confirm every medicine and dose with your doctor or pharmacist before taking it.",
            "कोई भी दवा लेने से पहले हर दवा और मात्रा अपने डॉक्टर या फार्मासिस्ट से ज़रूर पूछें।",
          )}
        </Text>
      </View>

      {data.warnings.length > 0 && (
        <View style={styles.warningBox}>
          {data.warnings.map((warning, index) => (
            <View key={index} style={styles.warningRow}>
              <Ionicons name="alert-circle" size={18} color="#f87171" />
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          ))}
        </View>
      )}

      {summary ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("Summary", "सारांश")}</Text>
          <Text style={styles.body}>{summary}</Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>
        {t("Medicines", "दवाइयाँ")} ({data.medicines.length})
      </Text>

      {data.medicines.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.body}>
            {t(
              "No medicines were found. Make sure the photo is clear and shows the whole prescription.",
              "कोई दवा नहीं मिली। सुनिश्चित करें कि फोटो साफ़ है और पूरा पर्चा दिख रहा है।",
            )}
          </Text>
        </View>
      )}

      {data.medicines.map((medicine, index) => {
        const chips = [
          medicine.dosage,
          medicine.frequency,
          medicine.duration,
          medicine.timing,
        ].filter(Boolean);
        const purpose = showHindi
          ? medicine.hindi_purpose || medicine.purpose
          : medicine.purpose;

        return (
          <View key={index} style={styles.card}>
            <View style={styles.medicineHeader}>
              <Text style={styles.medicineName}>{medicine.name}</Text>
              {medicine.unclear && (
                <View style={styles.unclearBadge}>
                  <Text style={styles.unclearText}>
                    {t("Please verify", "जाँच लें")}
                  </Text>
                </View>
              )}
            </View>

            {chips.length > 0 && (
              <View style={styles.chips}>
                {chips.map((chip, chipIndex) => (
                  <View key={chipIndex} style={styles.chip}>
                    <Text style={styles.chipText}>{chip}</Text>
                  </View>
                ))}
              </View>
            )}

            {purpose ? <Text style={styles.body}>{purpose}</Text> : null}
            {medicine.instructions ? (
              <Text style={styles.instruction}>{medicine.instructions}</Text>
            ) : null}
          </View>
        );
      })}

      {instructions.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("Advice", "सलाह")}</Text>
          {instructions.map((line, index) => (
            <Text
              key={index}
              style={[styles.body, { marginTop: index ? 6 : 0 }]}
            >
              • {line}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 12,
  },
  card: {
    backgroundColor: "#1e1e3f",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  metaLine: {
    color: "#9ca3af",
    fontSize: 14,
    marginBottom: 4,
  },
  metaValue: {
    color: "#fff",
    fontWeight: "600",
  },
  body: {
    color: "#d1d5db",
    fontSize: 14,
    lineHeight: 21,
  },
  confirmBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "rgba(96, 165, 250, 0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  confirmText: {
    flex: 1,
    color: "#93c5fd",
    fontSize: 13,
    lineHeight: 19,
  },
  warningBox: {
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  warningRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  warningText: {
    flex: 1,
    color: "#fca5a5",
    fontSize: 13,
    lineHeight: 19,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
    marginVertical: 8,
  },
  medicineHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 10,
  },
  medicineName: {
    flex: 1,
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  unclearBadge: {
    backgroundColor: "rgba(245, 158, 11, 0.18)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  unclearText: {
    color: "#fbbf24",
    fontSize: 11,
    fontWeight: "700",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    backgroundColor: "rgba(99, 102, 241, 0.2)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    color: "#c7d2fe",
    fontSize: 13,
    fontWeight: "600",
  },
  instruction: {
    color: "#fcd34d",
    fontSize: 13,
    marginTop: 8,
  },
});
