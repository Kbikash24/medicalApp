import * as Notifications from "expo-notifications";
import { Alert, Platform } from "react-native";
import { api } from "./api";
import { addDays, courseState, localDateKey, Medication } from "./medication";

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "";

// Android freezes a channel's sound and importance once created, so changing them needs a new id
const CHANNEL_ID = "medicine-alarm";
const OLD_CHANNEL_ID = "medicine-reminders";
const CATEGORY_ID = "dose-reminder";
export const ACTION_TAKEN = "taken";
export const ACTION_SNOOZE = "snooze";
const SNOOZE_MINUTES = 10;
const SNOOZE_PREFIX = "snooze-";
const MAX_DAYS_AHEAD = 30; // courses with an end date get one reminder per remaining day, up to this
const RESYNC_AFTER_MS = 30 * 60 * 1000;

/** ok: on time; approximate: Android may delay alarms (exact alarms not allowed); denied: notifications are off */
export type ReminderStatus = "ok" | "approximate" | "denied";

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

/** Asks once; returns false when notifications are off and the system will not ask again. */
export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function exactAlarmsAllowed(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}

/** Opens the system screen where the user allows exact alarms. */
export async function requestExactAlarms(): Promise<boolean> {
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Current state without prompting. */
export async function getReminderStatus(): Promise<ReminderStatus> {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return "denied";
    return (await exactAlarmsAllowed()) ? "ok" : "approximate";
  } catch {
    return "denied";
  }
}

async function prepare() {
  if (Platform.OS === "android") {
    await Notifications.deleteNotificationChannelAsync(OLD_CHANNEL_ID).catch(
      () => {},
    );
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Medicine alarms",
      description: "Alarm-style reminders for your medicine doses",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      enableVibrate: true,
      vibrationPattern: [0, 600, 300, 600, 300, 600],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      // Plays on the alarm volume, so it is heard even when the ringer is turned down
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
    { identifier: ACTION_TAKEN, buttonTitle: "Taken" },
    { identifier: ACTION_SNOOZE, buttonTitle: `Snooze ${SNOOZE_MINUTES} min` },
  ]);
}

export async function cancelAllReminders() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing to cancel, or notifications are unavailable here
  }
}

/** Cancel the scheduled doses but keep pending snoozes, which the user asked for explicitly. */
async function cancelDoseReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => !n.identifier.startsWith(SNOOZE_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Replace every scheduled reminder with the ones the current medicines need. */
export async function syncReminders(
  meds: Medication[],
): Promise<ReminderStatus> {
  try {
    const today = localDateKey();
    const due = meds.filter(
      (med) => courseState(med, today) === "current" && med.times.length > 0,
    );

    // Nothing to remind about: clear stale reminders without asking for permission
    if (due.length === 0) {
      await cancelDoseReminders();
      return getReminderStatus();
    }

    if (!(await ensurePermission())) return "denied";
    await prepare();
    await cancelDoseReminders();

    const exact = await exactAlarmsAllowed();
    const delivery = exact ? "alarmClock" : "bestEffort";
    const now = new Date();

    for (const med of due) {
      const body =
        [med.dosage, med.instructions].filter(Boolean).join(" • ") ||
        "Time for your dose";

      for (const time of med.times) {
        const [hour, minute] = time.split(":").map(Number);
        const content = {
          title: `Time for ${med.name}`,
          body,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
          categoryIdentifier: CATEGORY_ID,
          data: { medicationId: med.id, time },
        };

        if (!med.end_date) {
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour,
              minute,
              channelId: CHANNEL_ID,
              delivery,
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
              delivery,
            },
          });
        }
      }
    }
    return exact ? "ok" : "approximate";
  } catch {
    return "denied"; // reminders are a convenience; never block the screen
  }
}

let lastSyncAt = 0;

/** Reschedule from the server's list, e.g. after a reinstall or a change made on another device. */
export async function syncRemindersFromServer(force = false) {
  if (!force && Date.now() - lastSyncAt < RESYNC_AFTER_MS) return;
  try {
    const { data } = await api.get(`${BACKEND_URL}/api/medications`, {
      timeout: 60000,
    });
    await syncReminders(data);
    lastSyncAt = Date.now();
  } catch {
    // Offline or the server is waking up; the next app start tries again
  }
}

/** Fires a sample alarm in a few seconds so the user can check sound and permissions. */
export async function sendTestReminder(): Promise<boolean> {
  try {
    if (!(await ensurePermission())) return false;
    await prepare();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Test reminder",
        body: "This is how your medicine alarm will look and sound.",
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        channelId: CHANNEL_ID,
      },
    });
    return true;
  } catch {
    return false;
  }
}

async function snooze(content: Notifications.NotificationContent) {
  await prepare();
  const exact = await exactAlarmsAllowed();
  await Notifications.scheduleNotificationAsync({
    identifier: `${SNOOZE_PREFIX}${Date.now()}`,
    content: {
      title: content.title ?? "Time for your medicine",
      body: content.body ?? "",
      sound: true,
      priority: Notifications.AndroidNotificationPriority.MAX,
      categoryIdentifier: CATEGORY_ID,
      data: content.data,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + SNOOZE_MINUTES * 60 * 1000),
      channelId: CHANNEL_ID,
      delivery: exact ? "alarmClock" : "bestEffort",
    },
  });
}

/** Handles a tap or action button on a dose reminder. Returns true when the Medicines screen should open. */
export async function handleReminderResponse(
  response: Notifications.NotificationResponse,
): Promise<boolean> {
  const { content } = response.notification.request;
  const data = content.data as { medicationId?: string; time?: string };
  if (!data?.medicationId || !data?.time) return false;

  if (response.actionIdentifier === ACTION_TAKEN) {
    try {
      await api.put(
        `${BACKEND_URL}/api/medications/${data.medicationId}/doses`,
        { date: localDateKey(), time: data.time, taken: true },
        { timeout: 60000 },
      );
      return false;
    } catch {
      Alert.alert(
        "Could not mark as taken",
        "Please check your connection and tick the dose on the Medicines screen.",
      );
      return true;
    }
  }

  if (response.actionIdentifier === ACTION_SNOOZE) {
    try {
      await snooze(content);
    } catch {
      // The reminder was already shown once; nothing more to do
    }
    return false;
  }

  return true;
}
