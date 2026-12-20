import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useApiClient } from "../api/useApiClient";
import { describeApiError } from "../api/errors";
import { useAuth } from "../providers/AuthProvider";
import { HealthBar, healthColor, healthLabel } from "../components/HealthBar";
import { RoomTiles, useRoomTemplates } from "../components/RoomTiles";
import { RoomHealthDto, RoomOverviewResponse } from "../types/api";
import { confirmAction, showMessage } from "../utils/dialogs";
import { USER_STATS_KEY, useUserStats } from "../api/useUserStats";
import { PlantCard } from "../components/PlantCard";
import { RoomPhotoSheet, useRoomPhotos } from "../components/RoomPhotos";
import { colors, gradients } from "../theme";

export const ROOM_OVERVIEW_KEY = ["room-overview"];

export const HomeScreen = () => {
  const api = useApiClient();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const templatesQuery = useRoomTemplates();
  const [editing, setEditing] = useState(false);

  const refreshEverything = () => {
    void queryClient.invalidateQueries({ queryKey: ROOM_OVERVIEW_KEY });
    void queryClient.invalidateQueries({ queryKey: ["next-task"] });
    void queryClient.invalidateQueries({ queryKey: USER_STATS_KEY });
  };

  const addRoomMutation = useMutation({
    mutationFn: (key: string) => api.post("/api/rooms/from-template", { key }),
    onSuccess: () => refreshEverything(),
    onError: (mutationError) =>
      showMessage(
        "Raum nicht angelegt",
        describeApiError(
          mutationError,
          "Bitte versuche es gleich noch einmal.",
        ),
      ),
  });

  const removeRoomMutation = useMutation({
    mutationFn: (roomId: string) => api.delete(`/api/rooms/${roomId}`),
    onSuccess: () => refreshEverything(),
    onError: (mutationError) =>
      showMessage(
        "Raum nicht entfernt",
        describeApiError(
          mutationError,
          "Bitte versuche es gleich noch einmal.",
        ),
      ),
  });

  const confirmRemove = (room: RoomHealthDto) =>
    confirmAction(
      `${room.name} entfernen?`,
      "Die Schritte dieses Raums verschwinden. Deine XP, Level und Statistik bleiben erhalten.",
      "Entfernen",
      () => removeRoomMutation.mutate(room.id),
    );

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ROOM_OVERVIEW_KEY,
    queryFn: async () => {
      const response = await api.get<RoomOverviewResponse>(
        "/api/rooms/overview",
      );
      return response.data;
    },
    enabled: Boolean(token),
  });

  const statsQuery = useUserStats();
  const photosQuery = useRoomPhotos();
  const [photoRoom, setPhotoRoom] = useState<RoomHealthDto | null>(null);
  const plant = statsQuery.data?.stats.plant;
  const doneToday = statsQuery.data?.stats.weekOverview.at(-1)?.count ?? 0;

  const rooms = data?.rooms ?? [];
  const existingNames = new Set(rooms.map((room) => room.name));
  const addableTemplates = (templatesQuery.data ?? []).filter(
    (template) => !existingNames.has(template.name),
  );
  const homeHealth = rooms.length
    ? Math.round(
        rooms.reduce((sum, room) => sum + room.health, 0) / rooms.length,
      )
    : 0;

  return (
    <View style={styles.root}>
      <LinearGradient colors={gradients.screen} style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={["top"]}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => {
                  void refetch();
                  void statsQuery.refetch();
                }}
                tintColor={colors.white}
              />
            }
          >
            {plant ? <PlantCard plant={plant} doneToday={doneToday} /> : null}

            <View style={styles.titleRow}>
              <Text style={styles.title}>Dein Zuhause 🏠</Text>
              {rooms.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setEditing((value) => !value)}
                  style={styles.editChip}
                >
                  <Text style={styles.editChipText}>
                    {editing ? "Fertig" : "Bearbeiten"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={styles.subtitle}>
              Jeder Schritt macht einen Raum frischer. Mit der Zeit sinkt der
              Zustand wieder – ganz normal.
            </Text>

            {isLoading ? (
              <ActivityIndicator color={colors.white} style={styles.spinner} />
            ) : null}

            {isError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>
                  {describeApiError(
                    error,
                    "Räume konnten nicht geladen werden.",
                  )}
                </Text>
                <TouchableOpacity
                  onPress={() => refetch()}
                  style={styles.retry}
                >
                  <Text style={styles.retryText}>Erneut versuchen</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {rooms.length > 0 ? (
              <View style={styles.summary}>
                <Text
                  style={[
                    styles.summaryValue,
                    { color: healthColor(homeHealth) },
                  ]}
                >
                  {homeHealth}%
                </Text>
                <View style={styles.summaryText}>
                  <Text style={styles.summaryLabel}>Wohnung gesamt</Text>
                  <Text style={styles.summaryHint}>
                    {healthLabel(homeHealth)}
                  </Text>
                  <View style={styles.summaryBar}>
                    <HealthBar health={homeHealth} height={12} />
                  </View>
                </View>
              </View>
            ) : null}

            {rooms.map((room) => (
              <View key={room.id} style={styles.roomCard}>
                <View style={styles.roomHeader}>
                  <Text style={styles.roomName}>
                    {room.emoji ?? "🚪"} {room.name}
                  </Text>
                  <Text
                    style={[
                      styles.roomHealth,
                      { color: healthColor(room.health) },
                    ]}
                  >
                    {room.health}%
                  </Text>
                </View>
                <HealthBar health={room.health} />
                <View style={styles.roomFooter}>
                  <Text style={styles.roomLabel}>
                    {healthLabel(room.health)}
                  </Text>
                  {editing ? (
                    <TouchableOpacity
                      onPress={() => confirmRemove(room)}
                      disabled={removeRoomMutation.isPending}
                    >
                      <Text style={styles.removeText}>🗑️ Entfernen</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.roomRight}>
                      <TouchableOpacity
                        onPress={() => setPhotoRoom(room)}
                        style={styles.photoChip}
                        accessibilityLabel={`Vorher-Nachher-Fotos für ${room.name}`}
                      >
                        <Text style={styles.photoChipText}>
                          {photosQuery.data?.[room.id]?.after
                            ? "📸 ✨"
                            : photosQuery.data?.[room.id]?.before
                              ? "📸 Nachher?"
                              : "📸"}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.roomDue}>
                        {room.dueCount === 0
                          ? "Alles frisch ✅"
                          : `${room.dueCount} ${room.dueCount === 1 ? "Schritt" : "Schritte"} fällig`}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            ))}

            {addableTemplates.length > 0 && !isLoading ? (
              <View style={styles.addSection}>
                <Text style={styles.addTitle}>➕ Raum hinzufügen</Text>
                <Text style={styles.addHint}>
                  Antippen – fertig. Neue Schritte tauchen sofort im Fokus auf.
                </Text>
                {addRoomMutation.isPending ? (
                  <ActivityIndicator
                    color={colors.white}
                    style={styles.spinner}
                  />
                ) : (
                  <RoomTiles
                    templates={addableTemplates}
                    selected={[]}
                    onToggle={(key) => addRoomMutation.mutate(key)}
                  />
                )}
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
      <RoomPhotoSheet room={photoRoom} onClose={() => setPhotoRoom(null)} />
    </View>
  );
};

const styles = StyleSheet.create({
  roomRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  photoChip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  photoChipText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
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
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  editChip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editChipText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
  removeText: {
    color: colors.flame,
    fontSize: 13,
    fontWeight: "700",
  },
  addSection: {
    marginTop: 16,
  },
  addTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "800",
  },
  addHint: {
    color: colors.textFaint,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
  },
  title: {
    color: colors.white,
    fontSize: 28,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textFaint,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 20,
  },
  spinner: {
    marginTop: 32,
  },
  errorBox: {
    backgroundColor: "rgba(248,113,113,0.2)",
    borderRadius: 16,
    padding: 16,
  },
  errorText: {
    color: colors.white,
  },
  retry: {
    marginTop: 12,
  },
  retryText: {
    color: colors.white,
    fontWeight: "700",
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  summaryValue: {
    fontSize: 40,
    fontWeight: "900",
    marginRight: 18,
  },
  summaryText: {
    flex: 1,
  },
  summaryLabel: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  summaryHint: {
    color: colors.textSoft,
    fontSize: 13,
    marginTop: 2,
  },
  summaryBar: {
    marginTop: 10,
  },
  roomCard: {
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
  },
  roomHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  roomName: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "700",
  },
  roomHealth: {
    fontSize: 18,
    fontWeight: "900",
  },
  roomFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  roomLabel: {
    color: colors.textSoft,
    fontSize: 13,
  },
  roomDue: {
    color: colors.textFaint,
    fontSize: 13,
  },
});
