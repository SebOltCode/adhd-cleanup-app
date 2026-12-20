import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useApiClient } from "../api/useApiClient";
import { describeApiError } from "../api/errors";
import { BreakdownResponse, BreakdownStepDto } from "../types/api";
import { colors, gradients } from "../theme";

type AddTaskSheetProps = {
  visible: boolean;
  onClose: () => void;
  onCreated: (stepCount: number) => void;
};

const REPEAT_OPTIONS: { label: string; days: number | null }[] = [
  { label: "Einmalig", days: null },
  { label: "Alle 3 Tage", days: 3 },
  { label: "Wöchentlich", days: 7 },
];

const EXAMPLES = [
  "Schreibtisch ist voll Chaos",
  "Wäscheberg im Schlafzimmer",
  "Kühlschrank ausmisten",
];

const xpForMinutes = (minutes: number) => Math.min(25, 5 + minutes * 3);

/**
 * „Was nervt dich gerade?“ – Text rein, Mini-Schritte raus (KI oder Vorlage),
 * Schritte kurz prüfen, speichern. Danach kommen sie als Nächstes dran.
 */
export const AddTaskSheet = ({
  visible,
  onClose,
  onCreated,
}: AddTaskSheetProps) => {
  const api = useApiClient();
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("✨");
  const [steps, setSteps] = useState<BreakdownStepDto[] | null>(null);
  const [source, setSource] = useState<"ai" | "template">("template");
  const [repeatDays, setRepeatDays] = useState<number | null>(null);
  const [busy, setBusy] = useState<"breakdown" | "save" | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setText("");
      setSteps(null);
      setHint(null);
      setRepeatDays(null);
    }
  }, [visible]);

  const handleBreakdown = async (input = text) => {
    if (input.trim().length < 3) {
      setHint("Schreib kurz, was dich nervt – ein paar Wörter reichen.");
      return;
    }
    setHint(null);
    setBusy("breakdown");
    try {
      const response = await api.post<BreakdownResponse>(
        "/api/tasks/breakdown",
        { text: input.trim() },
      );
      const { breakdown } = response.data;
      setTitle(breakdown.title);
      setEmoji(breakdown.emoji);
      setSteps(breakdown.steps);
      setSource(breakdown.source);
    } catch (error) {
      setHint(
        describeApiError(
          error,
          "Das hat nicht geklappt. Versuch es gleich nochmal.",
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!steps || steps.length === 0) {
      return;
    }
    setBusy("save");
    try {
      await api.post("/api/tasks/custom", {
        title: title.trim().length >= 2 ? title.trim() : "Eigene Aufgabe",
        emoji,
        repeatDays,
        steps,
      });
      onCreated(steps.length);
    } catch (error) {
      setHint(describeApiError(error, "Speichern hat nicht geklappt."));
    } finally {
      setBusy(null);
    }
  };

  const updateStep = (index: number, description: string) =>
    setSteps(
      (current) =>
        current?.map((step, i) =>
          i === index ? { ...step, description } : step,
        ) ?? null,
    );

  const removeStep = (index: number) =>
    setSteps((current) => current?.filter((_, i) => i !== index) ?? null);

  const totalXp =
    steps?.reduce((sum, step) => sum + xpForMinutes(step.minutes), 0) ?? 0;
  const totalMinutes = steps?.reduce((sum, step) => sum + step.minutes, 0) ?? 0;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      transparent
    >
      <View style={styles.backdrop}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.sheetWrap}
        >
          <LinearGradient colors={gradients.screen} style={styles.sheet}>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.header}>
                <Text style={styles.title}>
                  {steps ? `${emoji} ${title}` : "Was nervt dich gerade? 💭"}
                </Text>
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.close}
                  accessibilityLabel="Schließen"
                >
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {!steps ? (
                <>
                  <Text style={styles.subtitle}>
                    Beschreib es in ein paar Wörtern. Wir machen daraus kleine
                    Schritte, die sich schaffen lassen.
                  </Text>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    placeholder="z. B. Schreibtisch ist voll Chaos"
                    placeholderTextColor={colors.muted}
                    style={styles.input}
                    maxLength={300}
                    multiline
                    autoFocus
                  />
                  <View style={styles.examples}>
                    {EXAMPLES.map((example) => (
                      <TouchableOpacity
                        key={example}
                        style={styles.exampleChip}
                        onPress={() => {
                          setText(example);
                          void handleBreakdown(example);
                        }}
                      >
                        <Text style={styles.exampleText}>{example}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
                  <Pressable
                    onPress={() => void handleBreakdown()}
                    disabled={busy !== null}
                  >
                    <LinearGradient
                      colors={gradients.cta}
                      style={styles.primary}
                    >
                      {busy === "breakdown" ? (
                        <View style={styles.loadingRow}>
                          <ActivityIndicator color={colors.violet} />
                          <Text style={styles.primaryText}> Zerlege…</Text>
                        </View>
                      ) : (
                        <Text style={styles.primaryText}>
                          In Mini-Schritte zerlegen ✨
                        </Text>
                      )}
                    </LinearGradient>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={styles.subtitle}>
                    {source === "ai" ? "Vorschlag von der KI" : "Vorschlag"} ·{" "}
                    {totalMinutes} Min · bis zu +{totalXp} XP. Tippe einen
                    Schritt an, um ihn zu ändern.
                  </Text>
                  {steps.map((step, index) => (
                    <View key={index} style={styles.stepRow}>
                      <Text style={styles.stepNumber}>{index + 1}</Text>
                      <TextInput
                        value={step.description}
                        onChangeText={(value) => updateStep(index, value)}
                        style={styles.stepInput}
                        maxLength={120}
                      />
                      <Text style={styles.stepMinutes}>{step.minutes}′</Text>
                      {steps.length > 1 ? (
                        <TouchableOpacity
                          onPress={() => removeStep(index)}
                          style={styles.stepRemove}
                          accessibilityLabel={`Schritt ${index + 1} entfernen`}
                        >
                          <Text style={styles.stepRemoveText}>✕</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ))}

                  <Text style={styles.sectionLabel}>Wie oft?</Text>
                  <View style={styles.repeatRow}>
                    {REPEAT_OPTIONS.map((option) => {
                      const active = option.days === repeatDays;
                      return (
                        <TouchableOpacity
                          key={option.label}
                          onPress={() => setRepeatDays(option.days)}
                          style={[
                            styles.repeatChip,
                            active && styles.repeatChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.repeatText,
                              active && styles.repeatTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
                  <Pressable
                    onPress={() => void handleSave()}
                    disabled={busy !== null}
                  >
                    <LinearGradient
                      colors={gradients.cta}
                      style={styles.primary}
                    >
                      {busy === "save" ? (
                        <ActivityIndicator color={colors.violet} />
                      ) : (
                        <Text style={styles.primaryText}>
                          Los, das schaffe ich 💪
                        </Text>
                      )}
                    </LinearGradient>
                  </Pressable>
                  <TouchableOpacity
                    onPress={() => setSteps(null)}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>
                      ← Anders beschreiben
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </LinearGradient>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(5,8,25,0.7)",
    justifyContent: "flex-end",
  },
  sheetWrap: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    maxHeight: "92%",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  content: {
    padding: 24,
    paddingBottom: 36,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900",
    flexShrink: 1,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  closeText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 16,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: colors.white,
    fontSize: 16,
    minHeight: 80,
    textAlignVertical: "top",
  },
  examples: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    marginBottom: 16,
  },
  exampleChip: {
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  exampleText: {
    color: colors.textSoft,
    fontSize: 13,
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 12,
  },
  primary: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryText: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: "900",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingLeft: 12,
    paddingRight: 6,
    marginBottom: 8,
  },
  stepNumber: {
    color: colors.dopamine,
    fontWeight: "900",
    fontSize: 15,
    width: 22,
  },
  stepInput: {
    flex: 1,
    color: colors.white,
    fontSize: 15,
    paddingVertical: 12,
  },
  stepMinutes: {
    color: colors.textFaint,
    fontSize: 13,
    marginHorizontal: 6,
  },
  stepRemove: {
    padding: 8,
  },
  stepRemoveText: {
    color: colors.textFaint,
    fontSize: 14,
  },
  sectionLabel: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
  },
  repeatRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  repeatChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderFaint,
  },
  repeatChipActive: {
    backgroundColor: "rgba(255,144,232,0.18)",
    borderColor: colors.dopamine,
  },
  repeatText: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
  },
  repeatTextActive: {
    color: colors.white,
  },
  secondary: {
    alignItems: "center",
    paddingVertical: 14,
  },
  secondaryText: {
    color: colors.white,
    fontWeight: "600",
  },
});
