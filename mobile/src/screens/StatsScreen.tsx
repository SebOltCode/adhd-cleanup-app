import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useUserStats } from "../api/useUserStats";
import { describeApiError } from "../api/errors";
import { useAuth } from "../providers/AuthProvider";
import { StatCard } from "../components/StatCard";
import { WeeklyChart } from "../components/WeeklyChart";
import { SaveProgressCard } from "../components/SaveProgressCard";
import { AchievementGrid } from "../components/AchievementGrid";
import { RewardsPanel } from "../components/RewardsPanel";
import { RemindersPanel } from "../components/RemindersPanel";
import { useAchievements, useRewards } from "../api/useProgressData";
import { colors, gradients, XP_PER_LEVEL } from "../theme";
import { confirmAction } from "../utils/dialogs";

export const StatsScreen = () => {
  const { user, logout } = useAuth();
  const { data, isFetching, isError, error, refetch } = useUserStats();
  const achievementsQuery = useAchievements();
  const rewardsQuery = useRewards();
  const joker = data?.stats.streakJoker;
  // „Gerettet“ nur anzeigen, solange es frisch ist (letzte 7 Tage).
  const jokerRescueRecent =
    joker?.lastUsedFor &&
    Date.now() - new Date(joker.lastUsedFor).getTime() <
      7 * 24 * 60 * 60 * 1000;

  const profile = data?.user ?? user;
  const level = profile?.level ?? 1;
  const experience = profile?.experience ?? 0;
  const progressWithinLevel = experience % XP_PER_LEVEL;

  const isGuest = profile?.isGuest ?? false;

  const handleLogout = () => {
    if (isGuest) {
      confirmAction(
        "Wirklich abmelden?",
        "Du bist als Gast unterwegs. Ohne Sichern ist dein Fortschritt danach weg.",
        "Trotzdem abmelden",
        () => void logout(),
      );
      return;
    }
    confirmAction(
      "Abmelden?",
      "Du kannst dich jederzeit wieder einloggen.",
      "Abmelden",
      () => void logout(),
    );
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={gradients.screen} style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={["top"]}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.level}>Level {level}</Text>
                <Text style={styles.greeting}>
                  Hallo {profile?.displayName ?? "du"} 👋
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => refetch()}
                disabled={isFetching}
                style={styles.pill}
              >
                <Text style={styles.pillText}>
                  {isFetching ? "Lädt…" : "Aktualisieren"}
                </Text>
              </TouchableOpacity>
            </View>

            {isError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  {describeApiError(
                    error,
                    "Statistiken konnten nicht geladen werden.",
                  )}
                </Text>
              </View>
            )}

            {isGuest ? <SaveProgressCard /> : null}

            <View style={styles.panel}>
              <Text style={styles.panelLabel}>XP bis Level-Up</Text>
              <View style={styles.progressTrack}>
                <LinearGradient
                  colors={gradients.xp}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[
                    styles.progressBar,
                    { width: `${(progressWithinLevel / XP_PER_LEVEL) * 100}%` },
                  ]}
                />
              </View>
              <Text style={styles.panelText}>
                {progressWithinLevel} / {XP_PER_LEVEL} XP
              </Text>
              <Text style={styles.panelTextSmallGap}>
                Streak 🔥 {profile?.streak ?? 0}{" "}
                {(profile?.streak ?? 0) === 1 ? "Tag" : "Tage"}
              </Text>
              {joker ? (
                <View style={styles.jokerBox}>
                  <Text style={styles.jokerText}>
                    {joker.available
                      ? "🃏 Joker bereit: Lässt du diese Woche einen Tag aus, bleibt deine Serie trotzdem."
                      : "🃏 Joker diese Woche schon eingesetzt – ab Montag gibt's einen neuen."}
                  </Text>
                  {jokerRescueRecent && joker.lastUsedFor ? (
                    <Text style={styles.jokerRescue}>
                      Dein Joker hat am{" "}
                      {new Date(joker.lastUsedFor).toLocaleDateString("de-DE", {
                        weekday: "long",
                      })}{" "}
                      deine Serie gerettet 💜
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>🎁 Deine Belohnungen</Text>
              <RewardsPanel rewards={rewardsQuery.data ?? []} />
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>
                🏅 Abzeichen{" "}
                <Text style={styles.panelCount}>
                  {achievementsQuery.data
                    ? `${achievementsQuery.data.unlockedCount} / ${achievementsQuery.data.achievements.length}`
                    : ""}
                </Text>
              </Text>
              {achievementsQuery.data ? (
                <AchievementGrid
                  achievements={achievementsQuery.data.achievements}
                />
              ) : (
                <ActivityIndicator
                  color={colors.white}
                  style={styles.spinner}
                />
              )}
            </View>

            <View style={styles.statRow}>
              <StatCard
                label="Räume"
                value={data?.stats.roomsCount ?? 0}
                accentColor={colors.primary}
              />
              <View style={styles.statGap} />
              <StatCard
                label="Woche"
                value={data?.stats.completedThisWeek ?? 0}
                accentColor={colors.success}
              />
              <View style={styles.statGap} />
              <StatCard
                label="Gesamt"
                value={data?.stats.totalCompleted ?? 0}
                accentColor={colors.dopamine}
              />
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Deine Woche</Text>
              {isFetching && !data ? (
                <ActivityIndicator
                  color={colors.white}
                  style={styles.spinner}
                />
              ) : (
                <WeeklyChart data={data?.stats.weekOverview ?? []} />
              )}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>🔔 Sanfte Erinnerungen</Text>

              <RemindersPanel />
            </View>

            <TouchableOpacity
              onPress={handleLogout}
              style={styles.logoutButton}
            >
              <Text style={styles.logoutText}>Abmelden</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    padding: 24,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  headerText: {
    flexShrink: 1,
    marginRight: 12,
  },
  level: {
    color: colors.textFaint,
    fontSize: 14,
  },
  greeting: {
    color: colors.white,
    fontSize: 28,
    fontWeight: "700",
  },
  pill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillText: {
    color: colors.white,
    fontSize: 14,
  },
  errorBox: {
    backgroundColor: "rgba(248,113,113,0.2)",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  errorText: {
    color: colors.white,
    fontSize: 14,
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
    marginBottom: 24,
  },
  panelLabel: {
    color: colors.textFaint,
    fontSize: 14,
    marginBottom: 8,
  },
  jokerBox: {
    marginTop: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
  },
  jokerText: {
    color: colors.textSoft,
    fontSize: 13,
    lineHeight: 18,
  },
  jokerRescue: {
    color: colors.dopamine,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
  },
  panelCount: {
    color: colors.textFaint,
    fontSize: 14,
    fontWeight: "600",
  },
  panelTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  progressTrack: {
    height: 12,
    backgroundColor: colors.surface,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    borderRadius: 999,
  },
  panelText: {
    color: colors.white,
    fontSize: 14,
    marginTop: 8,
  },
  panelTextSmallGap: {
    color: colors.white,
    fontSize: 14,
    marginTop: 4,
  },
  statRow: {
    flexDirection: "row",
    marginBottom: 24,
  },
  statGap: {
    width: 12,
  },
  spinner: {
    marginTop: 16,
  },
  logoutButton: {
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  logoutText: {
    color: colors.textSoft,
  },
});
