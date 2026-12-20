import { LinearGradient } from "expo-linear-gradient";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TaskDto } from "../types/api";
import { colors, gradients } from "../theme";

type TaskCardProps = {
  task: TaskDto;
};

export const TaskCard = memo(({ task }: TaskCardProps) => {
  const room = task.group.item.room;
  const item = task.group.item;
  const totalSteps = Math.max(
    task.stepsInGroup ?? task.sequence,
    task.sequence,
  );

  return (
    <LinearGradient
      colors={gradients.task}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.glow} />

      <View style={styles.locationRow}>
        <View style={styles.locationChip}>
          <Text style={styles.locationText} numberOfLines={1}>
            {room.emoji ?? "✨"} {room.name} · {item.icon ?? "📦"} {item.name}
          </Text>
        </View>
      </View>

      <Text style={styles.description}>{task.description}</Text>

      <View style={styles.metaRow}>
        <View style={styles.metaPill}>
          <Text style={styles.metaText}>
            ⏱️ {task.expectedDurationMinutes} Min
          </Text>
        </View>
        <View style={[styles.metaPill, styles.xpPill]}>
          <Text style={[styles.metaText, styles.xpText]}>
            ⭐ +{task.rewardPoints} XP
          </Text>
        </View>
      </View>

      <View style={styles.stepsRow}>
        <View style={styles.stepDots}>
          {Array.from({ length: totalSteps }).map((_, index) => (
            <View
              key={index}
              style={[
                styles.stepDot,
                index < task.sequence - 1 && styles.stepDotDone,
                index === task.sequence - 1 && styles.stepDotCurrent,
              ]}
            />
          ))}
        </View>
        <Text style={styles.stepText}>
          Schritt {task.sequence} von {totalSteps}
        </Text>
      </View>
    </LinearGradient>
  );
});

TaskCard.displayName = "TaskCard";

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    padding: 24,
    overflow: "hidden",
    shadowColor: "#a35cf6",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  glow: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  locationRow: {
    flexDirection: "row",
    marginBottom: 18,
  },
  locationChip: {
    backgroundColor: "rgba(11,18,48,0.25)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexShrink: 1,
  },
  locationText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  description: {
    color: colors.white,
    fontSize: 28,
    fontWeight: "800",
    lineHeight: 34,
    marginBottom: 18,
  },
  metaRow: {
    flexDirection: "row",
    marginBottom: 20,
  },
  metaPill: {
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  xpPill: {
    backgroundColor: colors.gold,
  },
  metaText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  xpText: {
    color: colors.ink,
  },
  stepsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepDots: {
    flexDirection: "row",
    marginRight: 10,
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.3)",
    marginRight: 5,
  },
  stepDotDone: {
    backgroundColor: colors.white,
  },
  stepDotCurrent: {
    width: 22,
    backgroundColor: colors.white,
  },
  stepText: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "600",
  },
});
