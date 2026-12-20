import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { describeApiError } from "../api/errors";
import { useApiClient } from "../api/useApiClient";
import { useAuth } from "../providers/AuthProvider";
import { TogetherResponse, TogetherSessionDto } from "../types/api";
import { colors, gradients } from "../theme";
import { confirmAction } from "../utils/dialogs";

export const TOGETHER_KEY = ["together"];
const MINUTE_OPTIONS = [15, 30, 45, 60] as const;

// Aktuelle Runde; während einer Runde wird regelmäßig nachgefragt, wer gerade dabei ist.
export const useTogether = () => {
  const api = useApiClient();
  const { token } = useAuth();
  return useQuery({
    queryKey: TOGETHER_KEY,
    queryFn: async () =>
      (await api.get<TogetherResponse>("/api/together/current")).data,
    enabled: Boolean(token),
    refetchInterval: (query) => (query.state.data?.session ? 15_000 : false),
  });
};

const shareCode = async (code: string) => {
  const message = `Räumst du mit mir auf? 🧹 Öffne ADHD Cleanup → „Gemeinsam aufräumen“ → Code ${code}`;
  try {
    await Share.share({ message });
  } catch {
    // Teilen wird nicht überall unterstützt – der Code steht ja groß da.
  }
};

const memberLine = (session: TogetherSessionDto) => {
  const others = session.members.filter(
    (member) => !member.isYou && member.active,
  );
  if (others.length === 0) {
    return "Teile den Code – sobald jemand dabei ist, siehst du es hier.";
  }
  if (others.length === 1) {
    return `${others[0].displayName} räumt auch gerade 💪`;
  }
  return `${others.map((member) => member.displayName).join(", ")} räumen auch gerade 💪`;
};

// Banner auf der Fokus-Seite, solange man in einer Runde ist.
export const TogetherBanner = ({
  session,
}: {
  session: TogetherSessionDto;
}) => {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const leaveMutation = useMutation({
    mutationFn: () => api.post("/api/together/leave"),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: TOGETHER_KEY }),
  });

  return (
    <View style={styles.banner}>
      <View style={styles.bannerTop}>
        <Text style={styles.bannerTitle}>👯 Gemeinsam aufräumen</Text>
        <Text style={styles.bannerTime}>noch {session.minutesLeft} Min</Text>
      </View>
      <Text style={styles.bannerLine}>{memberLine(session)}</Text>

      <View style={styles.members}>
        {session.members.map((member) => (
          <View
            key={`${member.displayName}-${member.isYou}`}
            style={styles.memberChip}
          >
            <View
              style={[
                styles.dot,
                member.active ? styles.dotActive : styles.dotIdle,
              ]}
            />
            <Text style={styles.memberText}>
              {member.isYou ? "Du" : member.displayName} · {member.stepsDone} ✓
            </Text>
          </View>
        ))}
      </View>

      {session.totalSteps > 0 ? (
        <Text style={styles.total}>
          Zusammen schon {session.totalSteps}{" "}
          {session.totalSteps === 1 ? "Schritt" : "Schritte"} 🎉
        </Text>
      ) : null}

      <View style={styles.bannerActions}>
        <TouchableOpacity
          onPress={() => void shareCode(session.code)}
          style={styles.codeChip}
        >
          <Text style={styles.codeText}>Code {session.code} · Teilen</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() =>
            confirmAction(
              "Runde verlassen?",
              "Deine Schritte bleiben dir natürlich erhalten.",
              "Verlassen",
              () => leaveMutation.mutate(),
            )
          }
        >
          <Text style={styles.leaveText}>Verlassen</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

type TogetherSheetProps = {
  visible: boolean;
  needsName: boolean;
  onClose: () => void;
};

// Runde starten oder per Code beitreten.
export const TogetherSheet = ({
  visible,
  needsName,
  onClose,
}: TogetherSheetProps) => {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState<number>(30);
  const [code, setCode] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  const done = (data: TogetherResponse) => {
    queryClient.setQueryData(TOGETHER_KEY, {
      session: data.session,
      needsName: false,
    });
    setHint(null);
    setCode("");
    onClose();
  };

  const nameOrHint = () => {
    const trimmed = name.trim();
    if (needsName && trimmed.length < 2) {
      setHint("Wie sollen die anderen dich sehen? Ein Vorname reicht.");
      return null;
    }
    return needsName ? trimmed : undefined;
  };

  const startMutation = useMutation({
    mutationFn: async (displayName?: string) =>
      (
        await api.post<TogetherResponse>("/api/together", {
          minutes,
          displayName,
        })
      ).data,
    onSuccess: done,
    onError: (error) =>
      setHint(describeApiError(error, "Das hat nicht geklappt.")),
  });

  const joinMutation = useMutation({
    mutationFn: async (displayName?: string) =>
      (
        await api.post<TogetherResponse>("/api/together/join", {
          code: code.trim(),
          displayName,
        })
      ).data,
    onSuccess: done,
    onError: (error) =>
      setHint(describeApiError(error, "Das hat nicht geklappt.")),
  });

  const busy = startMutation.isPending || joinMutation.isPending;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Schließen"
        />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>👯 Gemeinsam aufräumen</Text>
          <Text style={styles.sheetText}>
            Mit jemandem gleichzeitig aufräumen macht es viel leichter. Ihr
            seht, wer gerade dabei ist und wie viele Schritte ihr zusammen
            schafft. Andere sehen nur deinen Namen und deine Schritt-Zahl.
          </Text>

          {needsName ? (
            <>
              <Text style={styles.label}>
                Wie sollen die anderen dich sehen?
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="z. B. Sam"
                placeholderTextColor={colors.muted}
                style={styles.input}
                maxLength={20}
              />
            </>
          ) : null}

          <Text style={styles.label}>Neue Runde – wie lange?</Text>
          <View style={styles.minuteRow}>
            {MINUTE_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option}
                onPress={() => setMinutes(option)}
                style={[
                  styles.minuteChip,
                  minutes === option && styles.minuteChipActive,
                ]}
              >
                <Text style={styles.minuteText}>{option} Min</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            onPress={() => {
              const displayName = nameOrHint();
              if (displayName !== null) {
                startMutation.mutate(displayName);
              }
            }}
            disabled={busy}
          >
            <LinearGradient colors={gradients.cta} style={styles.primary}>
              {startMutation.isPending ? (
                <ActivityIndicator color={colors.violet} />
              ) : (
                <Text style={styles.primaryText}>Runde starten 🚀</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>oder</Text>
            <View style={styles.dividerLine} />
          </View>

          <Text style={styles.label}>Du hast einen Code bekommen?</Text>
          <View style={styles.joinRow}>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.toUpperCase())}
              placeholder="K7P2QX"
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.codeInput]}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
            />
            <TouchableOpacity
              onPress={() => {
                if (code.trim().length !== 6) {
                  setHint("Der Code hat 6 Zeichen.");
                  return;
                }
                const displayName = nameOrHint();
                if (displayName !== null) {
                  joinMutation.mutate(displayName);
                }
              }}
              disabled={busy}
              style={styles.joinButton}
            >
              {joinMutation.isPending ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.joinText}>Beitreten</Text>
              )}
            </TouchableOpacity>
          </View>

          {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}

          <TouchableOpacity onPress={onClose} style={styles.close}>
            <Text style={styles.closeText}>Später</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  banner: {
    backgroundColor: "rgba(56,189,248,0.12)",
    borderWidth: 1,
    borderColor: "rgba(56,189,248,0.4)",
    borderRadius: 20,
    padding: 14,
    marginBottom: 20,
  },
  bannerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bannerTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
  },
  bannerTime: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "600",
  },
  bannerLine: {
    color: colors.white,
    fontSize: 14,
    marginTop: 6,
  },
  members: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  memberChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  dotActive: {
    backgroundColor: colors.success,
  },
  dotIdle: {
    backgroundColor: colors.muted,
  },
  memberText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  total: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 10,
  },
  bannerActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  codeChip: {
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  codeText: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  leaveText: {
    color: colors.textFaint,
    fontSize: 13,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(5,8,30,0.7)",
  },
  sheet: {
    backgroundColor: "#16173f",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: 30,
  },
  sheetTitle: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900",
  },
  sheetText: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  label: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 18,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.white,
    fontSize: 16,
  },
  minuteRow: {
    flexDirection: "row",
    gap: 8,
  },
  minuteChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  minuteChipActive: {
    borderColor: "#38bdf8",
    backgroundColor: "rgba(56,189,248,0.2)",
  },
  minuteText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  primary: {
    marginTop: 14,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
  },
  primaryText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderFaint,
  },
  dividerText: {
    color: colors.textFaint,
    fontSize: 12,
    marginHorizontal: 10,
  },
  joinRow: {
    flexDirection: "row",
    gap: 8,
  },
  codeInput: {
    flex: 1,
    letterSpacing: 3,
    fontWeight: "800",
  },
  joinButton: {
    backgroundColor: colors.violet,
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  joinText: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 15,
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 12,
  },
  close: {
    alignItems: "center",
    paddingTop: 16,
  },
  closeText: {
    color: colors.textSoft,
    fontWeight: "600",
  },
});
