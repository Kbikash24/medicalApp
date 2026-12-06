import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { addDays, courseState, localDateKey, Medication } from "./medication";

const CHANNEL_ID = "medicine-reminders";
const MAX_DAYS_AHEAD = 30; // courses with an end date get one reminder per remaining day, up to this

export function initReminders() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function cancelAllReminders() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing to cancel, or notifications are unavailable here
  }
}

/** Replace every scheduled reminder with the ones the current medicines need. Returns false if notifications are not allowed. */
export async function syncReminders(meds: Medication[]): Promise<boolean> {
  try {
    if (!(await ensurePermission())) return false;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Medicine reminders",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    await Notifications.cancelAllScheduledNotificationsAsync();

    const today = localDateKey();
    const now = new Date();

    for (const med of meds) {
      if (courseState(med, today) !== "current") continue;

      const body =
        [med.dosage, med.instructions].filter(Boolean).join(" • ") ||
        "Time for your dose";
      const content = { title: `Time for ${med.name}`, body, sound: true };

      for (const time of med.times) {
        const [hour, minute] = time.split(":").map(Number);

        if (!med.end_date) {
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour,
              minute,
              channelId: CHANNEL_ID,
            },
          });
          continue;
        }

        // A finite course: schedule each remaining day so reminders stop by themselves
        for (let offset = 0; offset < MAX_DAYS_AHEAD; offset++) {
          const day = addDays(today, offset);
          if (day > med.end_date) break;

          const [year, month, dayOfMonth] = day.split("-").map(Number);
          const when = new Date(year, month - 1, dayOfMonth, hour, minute);
          if (when <= now) continue;

          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: when,
              channelId: CHANNEL_ID,
            },
          });
        }
      }
    }
    return true;
  } catch {
    return false; // reminders are a convenience; never block the screen
  }
}
