import { useState } from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useReminderSettings } from "../hooks/useReminders";
import { colors } from "../theme";
import {
  DEFAULT_REMINDER_SETTINGS,
  isWeb,
  MAX_REMINDER_TIMES,
  REMINDER_TIME_OPTIONS,
  requestReminderPermission,
} from "../utils/reminders";

// „Sanfte Erinnerungen“: selbst gewählte Zeiten, nie mehr als nötig.
export const RemindersPanel = () => {
  const { settings: loaded, save } = useReminderSettings();
  const settings = loaded ?? DEFAULT_REMINDER_SETTINGS;
  const [hint, setHint] = useState<string | null>(null);

  const toggle = async (enabled: boolean) => {
    setHint(null);
    if (enabled) {
      const granted = await requestReminderPermission();
      if (!granted) {
        setHint(
          isWeb
            ? "Dein Browser hat Benachrichtigungen blockiert. Du kannst sie in den Website-Einstellungen erlauben."
            : "Benachrichtigungen sind aus. Du kannst sie in den Einstellungen deines Handys für die App erlauben.",
        );
        return;
      }
    }
    await save({ ...settings, enabled });
  };

  const toggleTime = async (time: string) => {
    setHint(null);
    const selected = settings.times.includes(time);
    if (selected && settings.times.length === 1) {
      setHint(
        "Mindestens eine Uhrzeit brauchst du – oder schalte die Erinnerungen ganz aus.",
      );
      return;
    }
    if (!selected && settings.times.length >= MAX_REMINDER_TIMES) {
      setHint(`Höchstens ${MAX_REMINDER_TIMES} am Tag – sanft heißt sanft. 😉`);
      return;
    }
    const times = selected
      ? settings.times.filter((entry) => entry !== time)
      : [...settings.times, time].sort();
    await save({ ...settings, times });
  };

  return (
    <View>
      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.label}>Erinnere mich</Text>
          <Text style={styles.sub}>
            Nur an Tagen, an denen du noch nichts geschafft hast. Kein Druck,
            kein schlechtes Gewissen.
          </Text>
        </View>
        <Switch
          value={settings.enabled}
          onValueChange={(value) => void toggle(value)}
          trackColor={{ false: colors.surfaceStrong, true: colors.violet }}
          thumbColor={colors.white}
          accessibilityLabel="Sanfte Erinnerungen"
        />
      </View>

      {settings.enabled ? (
        <>
          <Text style={styles.timesLabel}>Wann passt es dir?</Text>
          <View style={styles.times}>
            {REMINDER_TIME_OPTIONS.map((time) => {
              const active = settings.times.includes(time);
              return (
                <TouchableOpacity
                  key={time}
                  onPress={() => void toggleTime(time)}
                  style={[styles.timeChip, active && styles.timeChipActive]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                >
                  <Text
                    style={[styles.timeText, active && styles.timeTextActive]}
                  >
                    {time}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.preview}>
            So klingt das: „Hast du 2 Minuten? 🧹 Ein einziger Mini-Schritt
            reicht heute völlig.“
          </Text>
          {isWeb ? (
            <Text style={styles.webNote}>
              Im Browser kommen Erinnerungen nur, solange die App offen ist. Auf
              dem Handy klappt es immer.
            </Text>
          ) : null}
        </>
      ) : null}

      {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  rowText: {
    flex: 1,
    marginRight: 12,
  },
  label: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  sub: {
    color: colors.textFaint,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  timesLabel: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 8,
  },
  times: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  timeChip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  timeChipActive: {
    backgroundColor: "rgba(139,92,246,0.3)",
    borderColor: colors.violet,
  },
  timeText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: "600",
  },
  timeTextActive: {
    color: colors.white,
    fontWeight: "800",
  },
  preview: {
    color: colors.textFaint,
    fontSize: 12,
    fontStyle: "italic",
    marginTop: 12,
  },
  webNote: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 8,
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 12,
  },
});
