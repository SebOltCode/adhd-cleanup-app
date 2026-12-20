import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AchievementDto } from "../types/api";
import { colors } from "../theme";

type AchievementGridProps = {
  achievements: AchievementDto[];
};

// Sammlung im Erfolge-Tab: freigeschaltete leuchten, gesperrte zeigen den Fortschritt.
export const AchievementGrid = ({ achievements }: AchievementGridProps) => {
  const [selected, setSelected] = useState<string | null>(null);
  const active = achievements.find((entry) => entry.key === selected) ?? null;

  return (
    <View>
      <View style={styles.grid}>
        {achievements.map((achievement) => {
          const ratio = Math.min(
            1,
            achievement.progress.current / achievement.progress.target,
          );
          return (
            <TouchableOpacity
              key={achievement.key}
              onPress={() =>
                setSelected(
                  selected === achievement.key ? null : achievement.key,
                )
              }
              style={[
                styles.badge,
                achievement.unlocked
                  ? styles.badgeUnlocked
                  : styles.badgeLocked,
                selected === achievement.key && styles.badgeSelected,
              ]}
              accessibilityLabel={`${achievement.title}${achievement.unlocked ? ", freigeschaltet" : ""}`}
            >
              <Text
                style={[
                  styles.emoji,
                  !achievement.unlocked && styles.emojiLocked,
                ]}
              >
                {achievement.emoji}
              </Text>
              <Text style={styles.title} numberOfLines={2}>
                {achievement.title}
              </Text>
              {!achievement.unlocked ? (
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.max(4, ratio * 100)}%` },
                    ]}
                  />
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {active ? (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>
            {active.emoji} {active.title}
          </Text>
          <Text style={styles.detailText}>{active.description}</Text>
          <Text style={styles.detailMeta}>
            {active.unlocked && active.unlockedAt
              ? `Freigeschaltet am ${new Date(active.unlockedAt).toLocaleDateString("de-DE")} 🎉`
              : `Fortschritt: ${active.progress.current} / ${active.progress.target}`}
          </Text>
        </View>
      ) : (
        <Text style={styles.tapHint}>
          Tippe ein Abzeichen an, um zu sehen, wie du es bekommst.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  badge: {
    width: "23%",
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 2,
    minHeight: 92,
  },
  badgeUnlocked: {
    backgroundColor: "rgba(251,191,36,0.14)",
    borderColor: "rgba(251,191,36,0.6)",
  },
  badgeLocked: {
    backgroundColor: colors.surfaceFaint,
    borderColor: colors.borderFaint,
  },
  badgeSelected: {
    borderColor: colors.dopamine,
  },
  emoji: {
    fontSize: 26,
  },
  emojiLocked: {
    opacity: 0.35,
  },
  title: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 4,
  },
  track: {
    alignSelf: "stretch",
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surface,
    marginTop: 6,
    marginHorizontal: 6,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.dopamine,
  },
  detail: {
    marginTop: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
  },
  detailTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
  },
  detailText: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: 4,
  },
  detailMeta: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
  },
  tapHint: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 10,
    textAlign: "center",
  },
});
