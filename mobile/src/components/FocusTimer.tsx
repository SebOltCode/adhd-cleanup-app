import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import { TaskDto } from "../types/api";
import { colors, gradients } from "../theme";

export const FOCUS_BONUS_XP = 5;

const RING_SIZE = 260;
const RING_STROKE = 16;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

type FocusTimerProps = {
  task: TaskDto | null;
  visible: boolean;
  isSubmitting: boolean;
  onDone: () => void;
  onClose: () => void;
};

const encouragement = (progress: number, finished: boolean) => {
  if (finished) {
    return "Zeit um! Wie lief's? 🙌";
  }
  if (progress < 0.15) {
    return "Einfach anfangen – der Rest kommt von allein.";
  }
  if (progress < 0.5) {
    return "Du bist drin! Weiter so 💪";
  }
  if (progress < 0.85) {
    return "Mehr als die Hälfte geschafft ✨";
  }
  return "Fast da – Endspurt! 🏁";
};

const formatTime = (ms: number) => {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
};

export const FocusTimer = ({
  task,
  visible,
  isSubmitting,
  onDone,
  onClose,
}: FocusTimerProps) => {
  const [durationMs, setDurationMs] = useState(0);
  // Mit Zeitstempeln statt Zählern, damit der Timer auch nach App-Wechsel stimmt.
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedRemaining, setPausedRemaining] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const finishedNotified = useRef(false);

  useEffect(() => {
    if (!visible || !task) {
      return;
    }
    const duration = Math.max(1, task.expectedDurationMinutes) * 60 * 1000;
    setDurationMs(duration);
    setEndAt(Date.now() + duration);
    setPausedRemaining(null);
    setNow(Date.now());
    finishedNotified.current = false;
  }, [visible, task]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [visible]);

  const remaining = pausedRemaining ?? Math.max(0, (endAt ?? now) - now);
  const finished = visible && endAt !== null && remaining <= 0;
  const progress = durationMs > 0 ? 1 - remaining / durationMs : 0;

  useEffect(() => {
    if (finished && !finishedNotified.current) {
      finishedNotified.current = true;
      if (Platform.OS !== "web") {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
      }
    }
  }, [finished]);

  const togglePause = () => {
    if (pausedRemaining !== null) {
      setEndAt(Date.now() + pausedRemaining);
      setPausedRemaining(null);
    } else {
      setPausedRemaining(remaining);
    }
  };

  const addTwoMinutes = () => {
    const extra = 2 * 60 * 1000;
    finishedNotified.current = false;
    setDurationMs((value) => Math.max(value, remaining) + extra);
    setEndAt(Date.now() + remaining + extra);
    setPausedRemaining(null);
  };

  if (!task) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      transparent={false}
    >
      <LinearGradient colors={gradients.screen} style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.room} numberOfLines={1}>
            {task.group.item.room.emoji ?? "✨"} {task.group.item.room.name} ·{" "}
            {task.group.item.name}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
            accessibilityLabel="Timer schließen"
          >
            <Text style={styles.closeText}>✕</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.task}>{task.description}</Text>

        <View style={styles.ringBox}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.surface}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={finished ? colors.success : colors.dopamine}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
              strokeDashoffset={
                RING_CIRCUMFERENCE * (1 - Math.min(1, progress))
              }
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={styles.time}>
              {finished ? "🎉" : formatTime(remaining)}
            </Text>
            <Text style={styles.ringHint}>
              {pausedRemaining !== null
                ? "Pausiert"
                : finished
                  ? "Geschafft?"
                  : "läuft"}
            </Text>
          </View>
        </View>

        <Text style={styles.encouragement}>
          {encouragement(progress, finished)}
        </Text>

        <View style={styles.actions}>
          <Pressable onPress={onDone} disabled={isSubmitting}>
            <LinearGradient colors={gradients.cta} style={styles.doneButton}>
              <Text style={styles.doneText}>
                {isSubmitting ? "Speichere…" : "Geschafft! ✅"}
              </Text>
              <Text style={styles.bonusText}>
                +{task.rewardPoints} XP · +{FOCUS_BONUS_XP} Fokus-Bonus
              </Text>
            </LinearGradient>
          </Pressable>

          <View style={styles.secondaryRow}>
            {finished ? (
              <TouchableOpacity
                onPress={addTwoMinutes}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryText}>⏱️ +2 Minuten</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={togglePause}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryText}>
                  {pausedRemaining !== null ? "▶️ Weiter" : "⏸️ Pause"}
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.gap} />
            <TouchableOpacity onPress={onClose} style={styles.secondaryButton}>
              <Text style={styles.secondaryText}>Später</Text>
            </TouchableOpacity>
          </View>
        </View>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    paddingTop: 56,
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    alignSelf: "stretch",
  },
  room: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  closeText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "700",
  },
  task: {
    color: colors.white,
    fontSize: 26,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 24,
    lineHeight: 32,
  },
  ringBox: {
    marginTop: 32,
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  ringCenter: {
    position: "absolute",
    alignItems: "center",
  },
  time: {
    color: colors.white,
    fontSize: 56,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  ringHint: {
    color: colors.textFaint,
    fontSize: 14,
    marginTop: 2,
  },
  encouragement: {
    color: colors.textSoft,
    fontSize: 16,
    textAlign: "center",
    marginTop: 24,
    minHeight: 22,
  },
  actions: {
    alignSelf: "stretch",
    marginTop: "auto",
    maxWidth: 480,
    width: "100%",
    marginHorizontal: "auto",
  },
  doneButton: {
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: "center",
  },
  doneText: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: "900",
  },
  bonusText: {
    color: colors.violet,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
  },
  secondaryRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  gap: {
    width: 12,
  },
  secondaryButton: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  secondaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
  },
});
