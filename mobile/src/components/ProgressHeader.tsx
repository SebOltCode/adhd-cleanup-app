import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import { colors, gradients, XP_PER_LEVEL } from "../theme";

type ProgressHeaderProps = {
  displayName?: string;
  level: number;
  experience: number;
  streak: number;
  doneToday: number;
  dailyGoal: number;
  // Nächste selbstgewählte Belohnung – macht XP greifbar.
  nextReward?: {
    emoji: string;
    title: string;
    xpLeft: number;
    reached: boolean;
  } | null;
};

export const ProgressHeader = ({
  displayName,
  level,
  experience,
  streak,
  doneToday,
  dailyGoal,
  nextReward,
}: ProgressHeaderProps) => {
  const xpInLevel = experience % XP_PER_LEVEL;
  const goalReached = doneToday >= dailyGoal;

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.greetingBox}>
          <Text style={styles.greeting} numberOfLines={1}>
            Hey {displayName ?? "du"} 👋
          </Text>
          <Text style={styles.subline}>Ein kleiner Schritt reicht.</Text>
        </View>
        <View style={[styles.chip, streak > 0 && styles.chipActive]}>
          <Text style={styles.chipText}>🔥 {streak}</Text>
        </View>
      </View>

      <View style={styles.xpRow}>
        <LinearGradient
          colors={gradients.xp}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.levelBadge}
        >
          <Text style={styles.levelLabel}>LVL</Text>
          <Text style={styles.levelValue}>{level}</Text>
        </LinearGradient>
        <View style={styles.xpBox}>
          <View style={styles.xpTextRow}>
            <Text style={styles.xpText}>
              {xpInLevel} / {XP_PER_LEVEL} XP
            </Text>
            <Text style={styles.xpHint}>
              noch {XP_PER_LEVEL - xpInLevel} bis Level {level + 1}
            </Text>
          </View>
          <View style={styles.track}>
            <LinearGradient
              colors={gradients.xp}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.fill, { width: `${Math.max(4, xpInLevel)}%` }]}
            />
          </View>
        </View>
      </View>

      <View style={styles.goalRow}>
        {Array.from({ length: dailyGoal }).map((_, index) => (
          <View
            key={index}
            style={[styles.goalDot, index < doneToday && styles.goalDotDone]}
          >
            {index < doneToday ? <Text style={styles.goalCheck}>✓</Text> : null}
          </View>
        ))}
        <Text style={styles.goalText}>
          {goalReached
            ? `Tagesziel geschafft! 🏆 (${doneToday})`
            : `Tagesziel: ${doneToday} / ${dailyGoal}`}
        </Text>
      </View>

      {nextReward ? (
        <View style={styles.rewardRow}>
          <Text style={styles.rewardText} numberOfLines={1}>
            {nextReward.reached
              ? `🎁 ${nextReward.emoji} ${nextReward.title} wartet auf dich – im Erfolge-Tab einlösen!`
              : `🎁 Noch ${nextReward.xpLeft} XP bis ${nextReward.emoji} ${nextReward.title}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 24,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  greetingBox: {
    flexShrink: 1,
    marginRight: 12,
  },
  greeting: {
    color: colors.white,
    fontSize: 26,
    fontWeight: "800",
  },
  subline: {
    color: colors.textFaint,
    fontSize: 14,
    marginTop: 2,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: "rgba(251,146,60,0.22)",
    borderWidth: 1,
    borderColor: "rgba(251,146,60,0.5)",
  },
  chipText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  xpRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  levelBadge: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  levelLabel: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  levelValue: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 24,
  },
  xpBox: {
    flex: 1,
  },
  xpTextRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
  },
  xpText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  xpHint: {
    color: colors.textFaint,
    fontSize: 12,
  },
  track: {
    height: 12,
    borderRadius: 999,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 999,
  },
  goalRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
  },
  goalDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.borderFaint,
    marginRight: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  goalDotDone: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  goalCheck: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "900",
  },
  rewardRow: {
    marginTop: 12,
    backgroundColor: "rgba(255,144,232,0.12)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rewardText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  goalText: {
    color: colors.textSoft,
    fontSize: 13,
    marginLeft: 6,
    flexShrink: 1,
  },
});
