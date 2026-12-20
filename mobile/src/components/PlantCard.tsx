import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { describeApiError } from "../api/errors";
import { useApiClient } from "../api/useApiClient";
import { USER_STATS_KEY } from "../api/useUserStats";
import { PlantDto } from "../types/api";
import { colors } from "../theme";
import { GrowingPlant } from "./GrowingPlant";

type PlantCardProps = {
  plant: PlantDto;
  doneToday: number;
};

// Pflanze, die mit jedem erledigten Schritt wächst – und nie welkt.
export const PlantCard = ({ plant, doneToday }: PlantCardProps) => {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(plant.name);
  const [hint, setHint] = useState<string | null>(null);

  const renameMutation = useMutation({
    mutationFn: (newName: string) =>
      api.patch("/api/users/me/plant", { name: newName }),
    onSuccess: () => {
      setEditing(false);
      setHint(null);
      void queryClient.invalidateQueries({ queryKey: USER_STATS_KEY });
    },
    onError: (error) =>
      setHint(describeApiError(error, "Name konnte nicht gespeichert werden.")),
  });

  const ratio = plant.nextStageName ? plant.growth : 1;
  const mood =
    doneToday > 0
      ? `${plant.name} freut sich – heute schon ${doneToday} ${doneToday === 1 ? "Schritt" : "Schritte"} 💚`
      : `${plant.name} wartet geduldig auf deinen ersten Schritt heute.`;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.plantBox}>
          <GrowingPlant stage={plant.stage} growth={plant.growth} size={120} />
          {doneToday > 0 ? (
            <Text style={[styles.sparkle, styles.sparkleLeft]}>✨</Text>
          ) : null}
          {doneToday > 0 ? (
            <Text style={[styles.sparkle, styles.sparkleRight]}>✨</Text>
          ) : null}
        </View>

        <View style={styles.info}>
          {editing ? (
            <View>
              <TextInput
                value={name}
                onChangeText={setName}
                style={styles.input}
                maxLength={24}
                autoFocus
                placeholder="Name"
                placeholderTextColor={colors.muted}
                onSubmitEditing={() => renameMutation.mutate(name.trim())}
              />
              <View style={styles.editRow}>
                <TouchableOpacity
                  onPress={() => renameMutation.mutate(name.trim())}
                  disabled={
                    renameMutation.isPending || name.trim().length === 0
                  }
                  style={styles.saveChip}
                >
                  <Text style={styles.saveText}>Speichern</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setEditing(false);
                    setName(plant.name);
                  }}
                >
                  <Text style={styles.cancelText}>Abbrechen</Text>
                </TouchableOpacity>
              </View>
              {hint ? <Text style={styles.hint}>{hint}</Text> : null}
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setName(plant.name);
                setEditing(true);
              }}
              accessibilityLabel={`Pflanze ${plant.name} umbenennen`}
            >
              <Text style={styles.name} numberOfLines={1}>
                {plant.name} <Text style={styles.pencil}>✏️</Text>
              </Text>
            </TouchableOpacity>
          )}

          <Text style={styles.stage}>
            {plant.emoji} {plant.stageName} · Stufe {plant.stage + 1}/
            {plant.maxStage + 1}
          </Text>

          <View style={styles.track}>
            <LinearGradient
              colors={["#4ade80", "#22c55e"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.fill, { width: `${Math.max(4, ratio * 100)}%` }]}
            />
          </View>
          <Text style={styles.next}>
            {plant.nextStageName
              ? `Noch ${plant.stepsToNext} ${plant.stepsToNext === 1 ? "Schritt" : "Schritte"} bis ${plant.nextStageName}`
              : "Voll erblüht – du bist unglaublich! 🌟"}
          </Text>
        </View>
      </View>
      <Text style={styles.mood}>{mood}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: "rgba(74,222,128,0.08)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(74,222,128,0.3)",
    padding: 16,
    marginBottom: 20,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  plantBox: {
    marginRight: 12,
  },
  sparkle: {
    position: "absolute",
    fontSize: 16,
  },
  sparkleLeft: {
    left: 4,
    top: 24,
  },
  sparkleRight: {
    right: 2,
    top: 54,
  },
  info: {
    flex: 1,
    paddingBottom: 8,
  },
  name: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900",
  },
  pencil: {
    fontSize: 14,
  },
  stage: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },
  track: {
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surface,
    overflow: "hidden",
    marginTop: 12,
  },
  fill: {
    height: "100%",
    borderRadius: 5,
  },
  next: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 6,
  },
  mood: {
    color: colors.textSoft,
    fontSize: 13,
    marginTop: 12,
    textAlign: "center",
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
  },
  saveChip: {
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  saveText: {
    color: colors.ink,
    fontWeight: "800",
    fontSize: 13,
  },
  cancelText: {
    color: colors.textSoft,
    fontSize: 13,
  },
  hint: {
    color: colors.gold,
    fontSize: 12,
    marginTop: 6,
  },
});
