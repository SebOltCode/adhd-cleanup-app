import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useApiClient } from "../api/useApiClient";
import { describeApiError } from "../api/errors";
import { USER_STATS_KEY, useUserStats } from "../api/useUserStats";
import { TaskCard } from "../components/TaskCard";
import { ProgressHeader } from "../components/ProgressHeader";
import {
  Celebration,
  CelebrationOverlay,
} from "../components/CelebrationOverlay";
import { FOCUS_BONUS_XP, FocusTimer } from "../components/FocusTimer";
import { EnergyChip, EnergyPicker } from "../components/EnergyPicker";
import { AddTaskSheet } from "../components/AddTaskSheet";
import { useEnergy } from "../hooks/useEnergy";
import { useReminderSync } from "../hooks/useReminders";
import {
  TOGETHER_KEY,
  TogetherBanner,
  TogetherSheet,
  useTogether,
} from "../components/Together";
import {
  ACHIEVEMENTS_KEY,
  REWARDS_KEY,
  useRewards,
} from "../api/useProgressData";
import { ROOM_OVERVIEW_KEY } from "./HomeScreen";
import {
  CompleteTaskResponse,
  DeferTaskResponse,
  NextTaskResponse,
  TaskDto,
} from "../types/api";
import { useAuth } from "../providers/AuthProvider";
import { colors, gradients } from "../theme";
import { showMessage } from "../utils/dialogs";
import { vibrate } from "../utils/haptics";

const NEXT_TASK_KEY = ["next-task"];
const DAILY_GOAL = 3;

export const TaskScreen = () => {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { refreshUser, token, user } = useAuth();
  const { data: stats } = useUserStats();
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  // Aufgabe beim Öffnen merken, damit der Timer beim Zuklappen nicht schon die nächste zeigt.
  const [timerTask, setTimerTask] = useState<TaskDto | null>(null);
  const ctaScale = useRef(new Animated.Value(1)).current;
  const energy = useEnergy();
  const rewardsQuery = useRewards();
  const nextReward =
    rewardsQuery.data?.find((reward) => !reward.redeemedAt) ?? null;
  const [energyPickerOpen, setEnergyPickerOpen] = useState(false);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [togetherOpen, setTogetherOpen] = useState(false);
  const togetherQuery = useTogether();
  const togetherSession = togetherQuery.data?.session ?? null;
  // Energie-Level filtert die Vorschläge; Power = keine Grenze.
  const energyParams = energy.maxMinutes
    ? { maxMinutes: energy.maxMinutes }
    : {};
  const nextTaskKey = [...NEXT_TASK_KEY, energy.maxMinutes ?? "all"];

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: nextTaskKey,
    queryFn: async () => {
      const response = await api.get<NextTaskResponse>("/api/tasks/next", {
        params: energyParams,
      });
      return response.data;
    },
    enabled: Boolean(token) && energy.isLoaded,
    staleTime: 30_000,
  });

  const profile = stats?.user ?? user;
  const level = profile?.level ?? 1;
  const doneToday = stats?.stats.weekOverview.at(-1)?.count ?? 0;
  // Erinnerungen von heute fallen weg, sobald ein Schritt geschafft ist.
  useReminderSync(stats ? doneToday : undefined);

  const showError = (title: string) => (mutationError: unknown) => {
    showMessage(
      title,
      describeApiError(mutationError, "Bitte versuche es gleich noch einmal."),
    );
  };

  const otherTaskMutation = useMutation({
    mutationFn: async (currentTaskId: string) => {
      const response = await api.get<NextTaskResponse>("/api/tasks/next", {
        params: { exclude: currentTaskId, ...energyParams },
      });
      return response.data;
    },
    onSuccess: (result) => {
      vibrate("light");
      queryClient.setQueryData<NextTaskResponse>(nextTaskKey, result);
    },
    onError: showError("Keine andere Aufgabe geladen"),
  });

  const deferMutation = useMutation({
    mutationFn: async (taskId: string) => {
      const response = await api.post<DeferTaskResponse>(
        `/api/tasks/${taskId}/defer`,
        undefined,
        { params: energyParams },
      );
      return response.data;
    },
    onSuccess: (result) => {
      vibrate("light");
      queryClient.setQueryData<NextTaskResponse>(nextTaskKey, {
        task: result.nextTask,
        pendingCount: result.pendingCount,
        tooLongCount: result.tooLongCount,
      });
      void queryClient.invalidateQueries({ queryKey: USER_STATS_KEY });
      void queryClient.invalidateQueries({ queryKey: ROOM_OVERVIEW_KEY });
    },
    onError: showError("Überspringen fehlgeschlagen"),
  });

  const completeMutation = useMutation({
    mutationFn: async ({
      taskId,
      focusBonus,
    }: {
      taskId: string;
      focusBonus: boolean;
    }) => {
      const response = await api.post<CompleteTaskResponse>(
        `/api/tasks/${taskId}/complete`,
        { focusBonus },
        { params: energyParams },
      );
      return response.data;
    },
    onSuccess: (result, { focusBonus }) => {
      setTimerOpen(false);
      if (result.reward > 0) {
        vibrate("success");
        // Nach dem Timer erst feiern, wenn das Timer-Fenster weggeklappt ist.
        const celebrate = (next: Celebration) =>
          focusBonus
            ? setTimeout(() => setCelebration(next), 350)
            : setCelebration(next);
        celebrate({
          id: Date.now(),
          reward: result.reward,
          levelUp: result.user.level > level ? result.user.level : null,
          streak: result.user.streak,
          goalReached: doneToday + 1 === DAILY_GOAL,
          focusBonus: result.focusBonus,
          room: result.room,
          achievements: result.achievements ?? [],
          rewardsReached: result.rewardsReached ?? [],
          savedByJoker: result.savedByJoker ?? false,
          plantGrew: result.plantGrew ?? null,
        });
      }
      queryClient.setQueryData<NextTaskResponse>(nextTaskKey, {
        task: result.nextTask,
        pendingCount: result.pendingCount,
        tooLongCount: result.tooLongCount,
      });
      void queryClient.invalidateQueries({ queryKey: USER_STATS_KEY });
      void queryClient.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY });
      void queryClient.invalidateQueries({ queryKey: REWARDS_KEY });
      void queryClient.invalidateQueries({ queryKey: TOGETHER_KEY });
      void refreshUser();
    },
    onError: showError("Abhaken fehlgeschlagen"),
  });

  const isBusy =
    completeMutation.isPending ||
    deferMutation.isPending ||
    otherTaskMutation.isPending;
  const currentTask = data?.task ?? null;
  const pendingCount = data?.pendingCount ?? 0;
  const remainingAfterCurrent = Math.max(
    0,
    pendingCount - (currentTask ? 1 : 0),
  );

  const pressCta = (toValue: number) =>
    Animated.spring(ctaScale, {
      toValue,
      friction: 5,
      useNativeDriver: Platform.OS !== "web",
    }).start();

  const handleComplete = () => {
    if (currentTask && !isBusy) {
      completeMutation.mutate({ taskId: currentTask.id, focusBonus: false });
    }
  };

  const handleTimerDone = () => {
    if (timerTask && !completeMutation.isPending) {
      completeMutation.mutate({ taskId: timerTask.id, focusBonus: true });
    }
  };

  const handleDefer = () => {
    if (currentTask && !isBusy) {
      deferMutation.mutate(currentTask.id);
    }
  };

  const handleOtherTask = () => {
    if (currentTask && !isBusy) {
      otherTaskMutation.mutate(currentTask.id);
    }
  };

  const renderTaskArea = () => {
    if (isLoading || isRefetching) {
      return (
        <View style={styles.placeholderCard}>
          <ActivityIndicator color={colors.white} />
        </View>
      );
    }

    if (isError) {
      return (
        <View style={styles.placeholderCard}>
          <Text style={styles.placeholderEmoji}>📡</Text>
          <Text style={styles.placeholderTitle}>
            Aufgabe konnte nicht geladen werden
          </Text>
          <Text style={styles.placeholderText}>
            {describeApiError(error, "Unbekannter Fehler.")}
          </Text>
          <TouchableOpacity onPress={() => refetch()} style={styles.pill}>
            <Text style={styles.pillText}>Erneut versuchen</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (currentTask) {
      return <TaskCard task={currentTask} />;
    }

    const tooLongCount = data?.tooLongCount ?? 0;
    if (tooLongCount > 0) {
      return (
        <View style={styles.placeholderCard}>
          <Text style={styles.placeholderEmoji}>🪫</Text>
          <Text style={styles.placeholderTitle}>
            Alle kurzen Schritte geschafft!
          </Text>
          <Text style={styles.placeholderText}>
            Stark! {tooLongCount}{" "}
            {tooLongCount === 1 ? "Schritt dauert" : "Schritte dauern"} etwas
            länger. Pause machen ist völlig okay – oder du traust dir noch einen
            zu.
          </Text>
          <TouchableOpacity
            onPress={() =>
              energy.chooseLevel(energy.level === "low" ? "normal" : "power")
            }
            style={styles.pill}
          >
            <Text style={styles.pillText}>Ich hab noch Energie ⚡</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.placeholderCard}>
        <Text style={styles.placeholderEmoji}>🏆</Text>
        <Text style={styles.placeholderTitle}>
          {pendingCount > 0 ? "Für heute geschafft!" : "Alles erledigt!"}
        </Text>
        <Text style={styles.placeholderText}>
          {pendingCount > 0
            ? `Gönn dir eine Pause. ${pendingCount} ${pendingCount === 1 ? "Schritt wartet" : "Schritte warten"} ab morgen auf dich.`
            : "Deine Wohnung sagt Danke. Zeit, das zu feiern! 🎈"}
        </Text>
        <TouchableOpacity onPress={() => refetch()} style={styles.pill}>
          <Text style={styles.pillText}>Aktualisieren</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={gradients.screen} style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={["top"]}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <ProgressHeader
              displayName={profile?.displayName}
              level={level}
              experience={profile?.experience ?? 0}
              streak={profile?.streak ?? 0}
              doneToday={doneToday}
              dailyGoal={DAILY_GOAL}
              nextReward={nextReward}
            />

            {togetherSession ? (
              <TogetherBanner session={togetherSession} />
            ) : null}

            {energy.isLoaded && (!energy.level || energyPickerOpen) ? (
              <EnergyPicker
                onChoose={(level) => {
                  vibrate("light");
                  energy.chooseLevel(level);
                  setEnergyPickerOpen(false);
                }}
              />
            ) : null}

            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleBox}>
                <Text style={styles.sectionTitle}>
                  Dein nächster Mini-Schritt
                </Text>
                {currentTask && remainingAfterCurrent > 0 ? (
                  <Text style={styles.sectionHint}>
                    noch {remainingAfterCurrent} danach
                  </Text>
                ) : null}
              </View>
              {energy.level && !energyPickerOpen ? (
                <EnergyChip
                  level={energy.level}
                  onPress={() => setEnergyPickerOpen(true)}
                />
              ) : null}
            </View>

            {renderTaskArea()}

            {currentTask ? (
              <View style={styles.actions}>
                <Animated.View style={{ transform: [{ scale: ctaScale }] }}>
                  <Pressable
                    onPress={handleComplete}
                    onPressIn={() => pressCta(0.96)}
                    onPressOut={() => pressCta(1)}
                    disabled={isBusy}
                    style={isBusy && styles.disabled}
                  >
                    <LinearGradient
                      colors={gradients.cta}
                      style={styles.primaryButton}
                    >
                      {completeMutation.isPending ? (
                        <ActivityIndicator color={colors.violet} />
                      ) : (
                        <Text style={styles.primaryButtonText}>
                          Geschafft! ✅
                        </Text>
                      )}
                    </LinearGradient>
                  </Pressable>
                </Animated.View>

                <TouchableOpacity
                  onPress={() => {
                    setTimerTask(currentTask);
                    setTimerOpen(true);
                  }}
                  disabled={isBusy}
                  style={[styles.timerButton, isBusy && styles.disabled]}
                >
                  <Text style={styles.timerButtonText}>
                    ▶️ Mit Timer starten
                  </Text>
                  <Text style={styles.timerButtonHint}>
                    +{FOCUS_BONUS_XP} XP Fokus-Bonus
                  </Text>
                </TouchableOpacity>

                <View style={styles.secondaryRow}>
                  <TouchableOpacity
                    onPress={handleDefer}
                    disabled={isBusy}
                    style={[styles.secondaryButton, isBusy && styles.disabled]}
                  >
                    {deferMutation.isPending ? (
                      <ActivityIndicator color={colors.white} />
                    ) : (
                      <Text style={styles.secondaryButtonText}>⏭️ Morgen</Text>
                    )}
                  </TouchableOpacity>
                  <View style={styles.secondaryGap} />
                  <TouchableOpacity
                    onPress={handleOtherTask}
                    disabled={isBusy || remainingAfterCurrent === 0}
                    style={[
                      styles.secondaryButton,
                      (isBusy || remainingAfterCurrent === 0) &&
                        styles.disabled,
                    ]}
                  >
                    {otherTaskMutation.isPending ? (
                      <ActivityIndicator color={colors.white} />
                    ) : (
                      <Text style={styles.secondaryButtonText}>
                        🔀 Was anderes
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={() => setAddTaskOpen(true)}
              style={styles.addTaskButton}
            >
              <Text style={styles.addTaskTitle}>💭 Was nervt dich gerade?</Text>
              <Text style={styles.addTaskHint}>
                Wir zerlegen es in Mini-Schritte
              </Text>
            </TouchableOpacity>

            {!togetherSession ? (
              <TouchableOpacity
                onPress={() => setTogetherOpen(true)}
                style={styles.togetherButton}
              >
                <Text style={styles.addTaskTitle}>👯 Gemeinsam aufräumen</Text>
                <Text style={styles.addTaskHint}>
                  Mit Freund:innen gleichzeitig – per Code
                </Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
      <FocusTimer
        task={timerTask}
        visible={timerOpen && Boolean(timerTask)}
        isSubmitting={completeMutation.isPending}
        onDone={handleTimerDone}
        onClose={() => setTimerOpen(false)}
      />
      <AddTaskSheet
        visible={addTaskOpen}
        onClose={() => setAddTaskOpen(false)}
        onCreated={(stepCount) => {
          setAddTaskOpen(false);
          vibrate("success");
          showMessage(
            "Gespeichert! 🎯",
            `${stepCount} Mini-Schritte warten auf dich – der erste kommt jetzt dran.`,
          );
          void queryClient.invalidateQueries({ queryKey: NEXT_TASK_KEY });
          void queryClient.invalidateQueries({ queryKey: ROOM_OVERVIEW_KEY });
          void queryClient.invalidateQueries({ queryKey: USER_STATS_KEY });
        }}
      />
      <TogetherSheet
        visible={togetherOpen}
        needsName={togetherQuery.data?.needsName ?? false}
        onClose={() => setTogetherOpen(false)}
      />
      <CelebrationOverlay celebration={celebration} />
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
    flexGrow: 1,
    padding: 24,
    paddingBottom: 32,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitleBox: {
    flexShrink: 1,
  },
  addTaskButton: {
    marginTop: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    paddingVertical: 16,
    alignItems: "center",
  },
  togetherButton: {
    marginTop: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(56,189,248,0.5)",
    paddingVertical: 16,
    alignItems: "center",
  },
  addTaskTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
  },
  addTaskHint: {
    color: colors.textFaint,
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "700",
  },
  sectionHint: {
    color: colors.textFaint,
    fontSize: 13,
  },
  placeholderCard: {
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    borderRadius: 28,
    padding: 32,
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  placeholderEmoji: {
    fontSize: 56,
    marginBottom: 12,
  },
  placeholderTitle: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
  },
  placeholderText: {
    color: colors.textSoft,
    fontSize: 15,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 21,
  },
  pill: {
    marginTop: 20,
    backgroundColor: colors.surface,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  pillText: {
    color: colors.white,
    fontWeight: "600",
  },
  actions: {
    marginTop: 24,
  },
  primaryButton: {
    paddingVertical: 20,
    borderRadius: 20,
    alignItems: "center",
  },
  primaryButtonText: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: "900",
  },
  timerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.dopamine,
    backgroundColor: "rgba(255,144,232,0.12)",
  },
  timerButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
  },
  timerButtonHint: {
    color: colors.dopamine,
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 8,
  },
  secondaryRow: {
    flexDirection: "row",
    marginTop: 12,
  },
  secondaryGap: {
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
  secondaryButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
  },
  disabled: {
    opacity: 0.5,
  },
});
