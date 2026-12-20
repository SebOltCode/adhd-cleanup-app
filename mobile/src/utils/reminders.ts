import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * Sanfte Erinnerungen – lokal auf dem Gerät geplant, ganz ohne Push-Server.
 * Regel: Wer an einem Tag schon einen Schritt geschafft hat, wird an dem Tag nicht mehr erinnert.
 * Die Texte machen nie Druck oder ein schlechtes Gewissen.
 */

export const REMINDER_TIME_OPTIONS = [
  "08:00",
  "10:00",
  "13:00",
  "17:00",
  "19:00",
  "21:00",
] as const;
export const MAX_REMINDER_TIMES = 3;

export type ReminderSettings = {
  enabled: boolean;
  times: string[];
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  times: ["19:00"],
};

const STORAGE_KEY = "adhd-cleanup/reminders";
const CHANNEL_ID = "gentle-reminders";
// So viele Tage im Voraus planen (iOS erlaubt max. 64 geplante Benachrichtigungen).
const DAYS_AHEAD = 7;

const MESSAGES = [
  {
    title: "Hast du 2 Minuten? 🧹",
    body: "Ein einziger Mini-Schritt reicht heute völlig.",
  },
  {
    title: "Kleiner Schritt, große Wirkung ✨",
    body: "Kurz ein Ding wegräumen – fertig. Du schaffst das.",
  },
  {
    title: "Deine Pflanze wartet 🌱",
    body: "Sie wächst mit jedem Schritt. Magst du ihr einen schenken?",
  },
  {
    title: "Nur wenn's passt 💜",
    body: "Kein Druck. Wenn du Lust hast: ein 2-Minuten-Schritt wartet.",
  },
  {
    title: "Dopamin-Pause? 🎉",
    body: "Ein Haken, ein bisschen Konfetti. Los geht's, wenn du magst.",
  },
];

export const loadReminderSettings = async (): Promise<ReminderSettings> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_REMINDER_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      times:
        Array.isArray(parsed.times) && parsed.times.length
          ? parsed.times
          : DEFAULT_REMINDER_SETTINGS.times,
    };
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
};

export const saveReminderSettings = (settings: ReminderSettings) =>
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));

const atTime = (base: Date, time: string, dayOffset: number) => {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date(base);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

// Nächste Erinnerungstermine: heute nur, wenn noch nichts erledigt wurde und die Uhrzeit noch kommt.
export const upcomingReminderDates = (
  times: string[],
  doneToday: number,
  now = new Date(),
) => {
  const dates: Date[] = [];
  for (let day = 0; day < DAYS_AHEAD; day += 1) {
    if (day === 0 && doneToday > 0) {
      continue;
    }
    for (const time of [...times].sort()) {
      const date = atTime(now, time, day);
      if (date.getTime() > now.getTime() + 60_000) {
        dates.push(date);
      }
    }
  }
  return dates;
};

const messageFor = (index: number) => MESSAGES[index % MESSAGES.length];

export const isWeb = Platform.OS === "web";

// Browser: Erinnerungen funktionieren nur, solange der Tab offen ist.
let webTimers: ReturnType<typeof setTimeout>[] = [];

const clearWebTimers = () => {
  webTimers.forEach((timer) => clearTimeout(timer));
  webTimers = [];
};

export const requestReminderPermission = async () => {
  if (isWeb) {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return false;
    }
    if (window.Notification.permission === "granted") {
      return true;
    }
    return (await window.Notification.requestPermission()) === "granted";
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
};

let handlerConfigured = false;

export const configureNotifications = async () => {
  if (isWeb || handlerConfigured) {
    return;
  }
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Sanfte Erinnerungen",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
};

/**
 * Plant alle Erinnerungen neu. Wird beim App-Start und nach jedem erledigten Schritt aufgerufen,
 * damit die Erinnerungen des heutigen Tages verschwinden, sobald etwas geschafft ist.
 */
export const syncReminders = async (
  settings: ReminderSettings,
  doneToday: number,
) => {
  const dates = settings.enabled
    ? upcomingReminderDates(settings.times, doneToday)
    : [];

  if (isWeb) {
    clearWebTimers();
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    if (window.Notification.permission !== "granted") {
      return;
    }
    // Nur heute und nur, solange die Seite offen ist (setTimeout reicht maximal ~24 Tage).
    const today = new Date().toDateString();
    dates
      .filter((date) => date.toDateString() === today)
      .forEach((date, index) => {
        const message = messageFor(date.getDate() + index);
        webTimers.push(
          setTimeout(() => {
            new window.Notification(message.title, { body: message.body });
          }, date.getTime() - Date.now()),
        );
      });
    return;
  }

  await configureNotifications();
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const [index, date] of dates.entries()) {
    const message = messageFor(date.getDate() + index);
    await Notifications.scheduleNotificationAsync({
      content: { title: message.title, body: message.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: CHANNEL_ID,
      },
    });
  }
};
