export interface Medication {
  id: string;
  name: string;
  dosage: string;
  instructions: string;
  times: string[]; // "HH:MM" 24-hour; empty means "as needed"
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  active: boolean;
  source_prescription_id: string | null;
}

export const TIME_PRESETS = [
  { time: "08:00", en: "Morning", hi: "सुबह" },
  { time: "12:00", en: "Noon", hi: "दोपहर" },
  { time: "14:00", en: "Afternoon", hi: "तीसरा पहर" },
  { time: "20:00", en: "Evening", hi: "शाम" },
  { time: "22:00", en: "Night", hi: "रात" },
];

export const DURATION_CHOICES: (number | null)[] = [null, 3, 5, 7, 14, 30];

/** Local calendar day as YYYY-MM-DD (not UTC, so "today" matches the user's clock). */
export function localDateKey(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return localDateKey(new Date(year, month - 1, day + days));
}

export function formatTime(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

export type CourseState = "upcoming" | "current" | "ended" | "stopped";

export function courseState(med: Medication, today: string): CourseState {
  if (!med.active) return "stopped";
  if (med.start_date > today) return "upcoming";
  if (med.end_date && med.end_date < today) return "ended";
  return "current";
}

export interface DoseSlot {
  medication: Medication;
  time: string;
}

/** Every scheduled dose for the day, earliest first. */
export function dosesForDay(meds: Medication[], today: string): DoseSlot[] {
  return meds
    .filter((med) => courseState(med, today) === "current")
    .flatMap((medication) =>
      medication.times.map((time) => ({ medication, time })),
    )
    .sort(
      (a, b) =>
        a.time.localeCompare(b.time) ||
        a.medication.name.localeCompare(b.medication.name),
    );
}

export const doseKey = (medicationId: string, time: string) =>
  `${medicationId}|${time}`;

/** Today's doses whose time has passed without being marked taken. */
export function missedDoses(
  meds: Medication[],
  taken: Set<string>,
  now: Date = new Date(),
): DoseSlot[] {
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return dosesForDay(meds, localDateKey(now)).filter(
    (slot) =>
      slot.time < clock && !taken.has(doseKey(slot.medication.id, slot.time)),
  );
}
