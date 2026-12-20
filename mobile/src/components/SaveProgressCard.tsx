import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { describeApiError } from "../api/errors";
import { useAuth } from "../providers/AuthProvider";
import { colors, gradients } from "../theme";
import { showMessage } from "../utils/dialogs";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SAVE_PROGRESS_BONUS_XP = 20;

// Für Gast-Accounts: Fortschritt mit E-Mail + Passwort sichern – freiwillig und mit Belohnung.
export const SaveProgressCard = () => {
  const { upgradeAccount } = useAuth();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    const missing = !EMAIL_PATTERN.test(email.trim())
      ? "Bitte gib eine gültige E-Mail-Adresse ein."
      : password.length < 6
        ? "Dein Passwort braucht mindestens 6 Zeichen."
        : null;
    setHint(missing);
    if (missing) {
      return;
    }

    try {
      setIsSaving(true);
      const bonus = await upgradeAccount({ email, password });
      showMessage(
        "Gesichert! 🔒",
        `Dein Fortschritt ist sicher. Als Dankeschön gibt's +${bonus} XP ⭐`,
      );
    } catch (error) {
      setHint(
        describeApiError(
          error,
          "Das hat nicht geklappt. Versuch es gleich nochmal.",
        ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🔒 Fortschritt sichern</Text>
      <Text style={styles.text}>
        Du spielst gerade als Gast. Sichere Level, XP und Streak mit E-Mail und
        Passwort – dann ist nichts verloren, auch auf einem neuen Handy.
      </Text>

      {open ? (
        <View style={styles.form}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="E-Mail"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Passwort (min. 6 Zeichen)"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={() => void handleSave()}
            style={styles.input}
          />
          {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
          <Pressable onPress={() => void handleSave()} disabled={isSaving}>
            <LinearGradient colors={gradients.cta} style={styles.button}>
              {isSaving ? (
                <ActivityIndicator color={colors.violet} />
              ) : (
                <Text style={styles.buttonText}>
                  Sichern · +{SAVE_PROGRESS_BONUS_XP} XP
                </Text>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => setOpen(true)}
          style={styles.openButton}
        >
          <Text style={styles.openButtonText}>
            Jetzt sichern · +{SAVE_PROGRESS_BONUS_XP} XP ⭐
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(251,191,36,0.12)",
    borderColor: "rgba(251,191,36,0.45)",
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  title: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "800",
  },
  text: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  form: {
    gap: 10,
    marginTop: 14,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: colors.white,
    fontSize: 15,
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
  },
  button: {
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
  },
  buttonText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  openButton: {
    marginTop: 14,
    backgroundColor: colors.gold,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
  },
  openButtonText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
});
