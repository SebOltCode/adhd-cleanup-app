import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../providers/AuthProvider";
import { RoomTiles, useRoomTemplates } from "../components/RoomTiles";
import { colors, gradients } from "../theme";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Muss zu backend/src/seeds/demoUser.ts passen; das Backend legt den Account im Dev-Modus automatisch an.
const DEMO_LOGIN = { email: "admin@test.de", password: "admin123" };

const PERKS = [
  { emoji: "🎯", text: "Immer nur ein Mini-Schritt" },
  { emoji: "⭐", text: "XP, Level & Streaks sammeln" },
  { emoji: "🎉", text: "Party bei jedem Häkchen" },
];

export const SetupScreen = () => {
  const { startAsGuest, login } = useAuth();
  const [mode, setMode] = useState<"start" | "rooms" | "login">("start");
  const templatesQuery = useRoomTemplates();
  const [selectedRooms, setSelectedRooms] = useState<string[] | null>(null);
  // Bis zur ersten Auswahl gelten die Standard-Räume als angetippt.
  const roomSelection =
    selectedRooms ??
    (templatesQuery.data ?? [])
      .filter((template) => template.isDefault)
      .map((template) => template.key);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isStart = mode === "start";
  const isRooms = mode === "rooms";

  const runAuth = async (action: () => Promise<void>) => {
    try {
      setIsSubmitting(true);
      await action();
    } catch (error) {
      // Fehler werden bereits im AuthProvider angezeigt.
      console.warn("Anmeldung fehlgeschlagen", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStart = () => {
    setHint(null);
    setMode("rooms");
  };

  const toggleRoom = (key: string) => {
    setHint(null);
    setSelectedRooms(
      roomSelection.includes(key)
        ? roomSelection.filter((entry) => entry !== key)
        : [...roomSelection, key],
    );
  };

  const handleFinishRooms = () => {
    if (templatesQuery.data && roomSelection.length === 0) {
      setHint("Tippe mindestens einen Raum an.");
      return;
    }
    // Ohne geladene Vorlagen (z. B. kurz offline) legt das Backend die Standard-Räume an.
    void runAuth(() =>
      startAsGuest(
        displayName,
        templatesQuery.data ? roomSelection : undefined,
      ),
    );
  };

  const handleLogin = () => {
    // Statt eines ausgegrauten Buttons sagen wir freundlich, was noch fehlt.
    const missing = !EMAIL_PATTERN.test(email.trim())
      ? "Bitte gib eine gültige E-Mail-Adresse ein."
      : !password
        ? "Bitte gib dein Passwort ein."
        : null;
    setHint(missing);
    if (!missing) {
      void runAuth(() => login({ email, password }));
    }
  };

  const switchMode = () => {
    setHint(null);
    setMode(isStart ? "login" : "start");
  };

  if (isRooms) {
    return (
      <LinearGradient colors={gradients.screen} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.container}>
            <Text style={styles.stepLabel}>Schritt 2 von 2</Text>
            <Text style={styles.title}>Was gehört zu deinem Zuhause? 🏠</Text>
            <Text style={styles.intro}>
              Tippe an, was du hast. Räume ergänzen geht später jederzeit.
            </Text>

            <RoomTiles
              templates={templatesQuery.data}
              isLoading={templatesQuery.isLoading}
              selected={roomSelection}
              onToggle={toggleRoom}
            />

            {hint ? (
              <Text style={[styles.hint, styles.roomsHint]}>👉 {hint}</Text>
            ) : null}

            <Pressable
              onPress={handleFinishRooms}
              disabled={isSubmitting}
              style={styles.roomsButton}
            >
              <LinearGradient
                colors={gradients.cta}
                style={styles.primaryButton}
              >
                {isSubmitting ? (
                  <ActivityIndicator color={colors.violet} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Fertig – los geht's 🚀
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
            <TouchableOpacity
              style={styles.switchMode}
              onPress={() => setMode("start")}
            >
              <Text style={styles.switchModeText}>← Zurück</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={gradients.screen} style={styles.flex}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <LinearGradient
              colors={gradients.task}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logo}
            >
              <Text style={styles.logoEmoji}>🧹</Text>
            </LinearGradient>

            <Text style={styles.title}>
              {isStart ? "Los geht's! ✨" : "Willkommen zurück 👋"}
            </Text>
            <Text style={styles.intro}>
              {isStart
                ? "Aufräumen in Mini-Schritten. Kein Druck, nur kleine Erfolge."
                : "Melde dich an, um deinen gesicherten Fortschritt zu laden."}
            </Text>

            {isStart ? (
              <>
                <View style={styles.perks}>
                  {PERKS.map((perk) => (
                    <View key={perk.text} style={styles.perkRow}>
                      <Text style={styles.perkEmoji}>{perk.emoji}</Text>
                      <Text style={styles.perkText}>{perk.text}</Text>
                    </View>
                  ))}
                </View>

                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Wie heißt du? (optional)"
                  placeholderTextColor={colors.muted}
                  autoComplete="name"
                  returnKeyType="go"
                  onSubmitEditing={handleStart}
                  style={[styles.input, styles.singleInput]}
                />

                <Pressable onPress={handleStart} disabled={isSubmitting}>
                  <LinearGradient
                    colors={gradients.cta}
                    style={styles.primaryButton}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color={colors.violet} />
                    ) : (
                      <Text style={styles.primaryButtonText}>
                        Los geht's 🚀
                      </Text>
                    )}
                  </LinearGradient>
                </Pressable>
                <Text style={styles.noAccountHint}>
                  Kein Account nötig – sichern kannst du später.
                </Text>
              </>
            ) : (
              <>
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
                    placeholder="Passwort"
                    placeholderTextColor={colors.muted}
                    secureTextEntry
                    autoComplete="current-password"
                    onSubmitEditing={handleLogin}
                    style={styles.input}
                  />
                </View>

                {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}

                <Pressable onPress={handleLogin} disabled={isSubmitting}>
                  <LinearGradient
                    colors={gradients.cta}
                    style={styles.primaryButton}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color={colors.violet} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Einloggen</Text>
                    )}
                  </LinearGradient>
                </Pressable>
              </>
            )}

            <TouchableOpacity style={styles.switchMode} onPress={switchMode}>
              <Text style={styles.switchModeText}>
                {isStart
                  ? "Ich habe schon einen Account"
                  : "← Zurück – ohne Account starten"}
              </Text>
            </TouchableOpacity>

            {__DEV__ && (
              <TouchableOpacity
                disabled={isSubmitting}
                onPress={() => void runAuth(() => login(DEMO_LOGIN))}
                style={styles.demoButton}
              >
                <Text style={styles.demoButtonText}>
                  🧪 Mit Test-Account einloggen
                </Text>
                <Text style={styles.demoHint}>
                  {DEMO_LOGIN.email} · {DEMO_LOGIN.password}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  stepLabel: {
    color: colors.dopamine,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6,
  },
  roomsHint: {
    marginTop: 12,
    marginBottom: 0,
  },
  roomsButton: {
    marginTop: 20,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    padding: 28,
    justifyContent: "center",
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logoEmoji: {
    fontSize: 38,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    color: colors.white,
    marginBottom: 8,
  },
  intro: {
    color: colors.textSoft,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 20,
  },
  perks: {
    backgroundColor: colors.surfaceFaint,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  perkRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  perkEmoji: {
    fontSize: 18,
    width: 30,
  },
  perkText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
  },
  form: {
    gap: 12,
    marginBottom: 12,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    paddingHorizontal: 18,
    paddingVertical: 15,
    color: colors.white,
    fontSize: 16,
  },
  singleInput: {
    marginBottom: 12,
  },
  hint: {
    color: colors.gold,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 12,
  },
  primaryButton: {
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: "center",
    marginTop: 4,
  },
  primaryButtonText: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "900",
  },
  noAccountHint: {
    color: colors.textFaint,
    fontSize: 13,
    textAlign: "center",
    marginTop: 10,
  },
  switchMode: {
    marginTop: 20,
    paddingVertical: 4,
  },
  switchModeText: {
    color: colors.white,
    textAlign: "center",
    fontWeight: "600",
  },
  demoButton: {
    marginTop: 28,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  demoButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "600",
  },
  demoHint: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 4,
  },
});
