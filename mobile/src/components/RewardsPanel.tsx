import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { describeApiError } from "../api/errors";
import { REWARDS_KEY } from "../api/useProgressData";
import { useApiClient } from "../api/useApiClient";
import { RewardDto } from "../types/api";
import { colors, gradients } from "../theme";
import { confirmAction, showMessage } from "../utils/dialogs";

const XP_OPTIONS = [
  { xp: 50, hint: "≈ 4 Schritte" },
  { xp: 100, hint: "≈ 1 Level" },
  { xp: 250, hint: "großes Ding" },
];

const IDEAS = [
  "🍿 Kinoabend",
  "🍦 Eis essen",
  "🛁 Badewanne",
  "🎮 Zocken ohne schlechtes Gewissen",
];

type RewardsPanelProps = {
  rewards: RewardDto[];
};

// „Bei 100 XP gönne ich mir …“ – echte Belohnungen machen die XP greifbar.
export const RewardsPanel = ({ rewards }: RewardsPanelProps) => {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [xp, setXp] = useState(100);
  const [hint, setHint] = useState<string | null>(null);

  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: REWARDS_KEY });

  const createMutation = useMutation({
    mutationFn: (input: { title: string; emoji?: string; xp: number }) =>
      api.post("/api/rewards", input),
    onSuccess: () => {
      setAdding(false);
      setTitle("");
      setHint(null);
      refresh();
    },
    onError: (error) =>
      setHint(describeApiError(error, "Speichern hat nicht geklappt.")),
  });

  const redeemMutation = useMutation({
    mutationFn: (rewardId: string) =>
      api.post(`/api/rewards/${rewardId}/redeem`),
    onSuccess: (_result, rewardId) => {
      const reward = rewards.find((entry) => entry.id === rewardId);
      showMessage(
        "Gönn es dir! 🎉",
        `${reward?.emoji ?? "🎁"} ${reward?.title ?? "Deine Belohnung"} – du hast es dir verdient.`,
      );
      refresh();
    },
    onError: (error) =>
      showMessage(
        "Noch nicht ganz",
        describeApiError(error, "Bitte versuche es gleich noch einmal."),
      ),
  });

  const removeMutation = useMutation({
    mutationFn: (rewardId: string) => api.delete(`/api/rewards/${rewardId}`),
    onSuccess: refresh,
  });

  const handleCreate = () => {
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setHint("Worauf freust du dich? Ein paar Wörter reichen.");
      return;
    }
    // Ein Emoji am Anfang wird als Symbol übernommen.
    const emojiMatch = trimmed.match(/^(\p{Extended_Pictographic}️?)\s*(.+)$/u);
    createMutation.mutate({
      title: emojiMatch ? emojiMatch[2] : trimmed,
      emoji: emojiMatch ? emojiMatch[1] : undefined,
      xp,
    });
  };

  const openRewards = rewards.filter((reward) => !reward.redeemedAt);
  const redeemed = rewards.filter((reward) => reward.redeemedAt);

  return (
    <View>
      {openRewards.length === 0 && !adding ? (
        <Text style={styles.empty}>
          Was gönnst du dir, wenn du genug XP gesammelt hast? Leg dir eine
          Belohnung fest – das macht jeden Schritt greifbarer.
        </Text>
      ) : null}

      {openRewards.map((reward) => {
        const ratio = reward.xpEarned / reward.xpNeeded;
        return (
          <View
            key={reward.id}
            style={[styles.reward, reward.reached && styles.rewardReached]}
          >
            <View style={styles.rewardHeader}>
              <Text style={styles.rewardTitle} numberOfLines={2}>
                {reward.emoji} {reward.title}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  confirmAction(
                    "Belohnung löschen?",
                    reward.title,
                    "Löschen",
                    () => removeMutation.mutate(reward.id),
                  )
                }
                accessibilityLabel={`${reward.title} löschen`}
              >
                <Text style={styles.remove}>✕</Text>
              </TouchableOpacity>
            </View>
            {reward.reached ? (
              <TouchableOpacity
                onPress={() => redeemMutation.mutate(reward.id)}
                disabled={redeemMutation.isPending}
              >
                <LinearGradient
                  colors={gradients.xp}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.redeem}
                >
                  <Text style={styles.redeemText}>
                    🎁 Erreicht! Jetzt einlösen
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : (
              <>
                <View style={styles.track}>
                  <LinearGradient
                    colors={gradients.xp}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[
                      styles.fill,
                      { width: `${Math.max(3, ratio * 100)}%` },
                    ]}
                  />
                </View>
                <Text style={styles.rewardMeta}>
                  {reward.xpEarned} / {reward.xpNeeded} XP · noch{" "}
                  {reward.xpLeft}
                </Text>
              </>
            )}
          </View>
        );
      })}

      {adding ? (
        <View style={styles.form}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="z. B. 🍿 Kinoabend"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={60}
            autoFocus
          />
          <View style={styles.ideas}>
            {IDEAS.map((idea) => (
              <TouchableOpacity
                key={idea}
                onPress={() => setTitle(idea)}
                style={styles.ideaChip}
              >
                <Text style={styles.ideaText}>{idea}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Nach wie vielen XP?</Text>
          <View style={styles.xpRow}>
            {XP_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.xp}
                onPress={() => setXp(option.xp)}
                style={[styles.xpChip, xp === option.xp && styles.xpChipActive]}
              >
                <Text style={styles.xpValue}>{option.xp} XP</Text>
                <Text style={styles.xpHint}>{option.hint}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
          <TouchableOpacity
            onPress={handleCreate}
            disabled={createMutation.isPending}
          >
            <LinearGradient colors={gradients.cta} style={styles.save}>
              {createMutation.isPending ? (
                <ActivityIndicator color={colors.violet} />
              ) : (
                <Text style={styles.saveText}>Belohnung festlegen 🎁</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setAdding(false)}
            style={styles.cancel}
          >
            <Text style={styles.cancelText}>Abbrechen</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => setAdding(true)}
          style={styles.addButton}
        >
          <Text style={styles.addText}>➕ Belohnung festlegen</Text>
        </TouchableOpacity>
      )}

      {redeemed.length > 0 ? (
        <Text style={styles.redeemedLine}>
          Schon gegönnt:{" "}
          {redeemed
            .map((reward) => `${reward.emoji} ${reward.title}`)
            .join(" · ")}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  empty: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  reward: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  rewardReached: {
    borderColor: colors.gold,
  },
  rewardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  rewardTitle: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
    flexShrink: 1,
  },
  remove: {
    color: colors.textFaint,
    fontSize: 14,
    paddingLeft: 12,
  },
  track: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceFaint,
    overflow: "hidden",
    marginTop: 10,
  },
  fill: {
    height: "100%",
    borderRadius: 5,
  },
  rewardMeta: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 6,
  },
  redeem: {
    marginTop: 10,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  redeemText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  form: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
  },
  input: {
    backgroundColor: colors.surfaceFaint,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.white,
    fontSize: 15,
  },
  ideas: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  ideaChip: {
    backgroundColor: colors.surfaceFaint,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  ideaText: {
    color: colors.textSoft,
    fontSize: 12,
  },
  label: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 14,
    marginBottom: 8,
  },
  xpRow: {
    flexDirection: "row",
    gap: 8,
  },
  xpChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  xpChipActive: {
    borderColor: colors.gold,
    backgroundColor: "rgba(251,191,36,0.14)",
  },
  xpValue: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "800",
  },
  xpHint: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
  },
  save: {
    marginTop: 14,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  cancel: {
    alignItems: "center",
    paddingTop: 12,
  },
  cancelText: {
    color: colors.textSoft,
    fontWeight: "600",
  },
  addButton: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    paddingVertical: 14,
    alignItems: "center",
  },
  addText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  redeemedLine: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 12,
  },
});
