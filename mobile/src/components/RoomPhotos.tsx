import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors } from "../theme";
import { confirmAction } from "../utils/dialogs";
import {
  deleteRoomPhotos,
  loadPhotoStore,
  PhotoKind,
  RoomPhoto,
  takeRoomPhoto,
} from "../utils/photos";
import { vibrate } from "../utils/haptics";

export const ROOM_PHOTOS_KEY = ["room-photos"];

export const useRoomPhotos = () =>
  useQuery({
    queryKey: ROOM_PHOTOS_KEY,
    queryFn: loadPhotoStore,
    staleTime: Infinity,
  });

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
  });

const PhotoSlot = ({ label, photo }: { label: string; photo?: RoomPhoto }) => (
  <View style={styles.slot}>
    {photo ? (
      <Image
        source={{ uri: photo.uri }}
        style={styles.photo}
        resizeMode="cover"
        accessibilityLabel={`${label}-Foto`}
      />
    ) : (
      <View style={[styles.photo, styles.placeholder]}>
        <Text style={styles.placeholderEmoji}>📷</Text>
      </View>
    )}
    <Text style={styles.slotLabel}>
      {label}
      {photo ? ` · ${formatDate(photo.takenAt)}` : ""}
    </Text>
  </View>
);

type RoomPhotoSheetProps = {
  room: { id: string; name: string; emoji?: string | null } | null;
  onClose: () => void;
};

// Vorher/Nachher für einen Raum: der Vergleich ist oft die schönste Belohnung.
export const RoomPhotoSheet = ({ room, onClose }: RoomPhotoSheetProps) => {
  const queryClient = useQueryClient();
  const { data: store } = useRoomPhotos();
  const [hint, setHint] = useState<string | null>(null);
  const photos = room ? (store?.[room.id] ?? {}) : {};

  const pickMutation = useMutation({
    mutationFn: async ({
      kind,
      source,
    }: {
      kind: PhotoKind;
      source: "camera" | "library";
    }) =>
      room
        ? takeRoomPhoto(room.id, kind, source)
        : ({ status: "cancelled" } as const),
    onSuccess: (result, { kind }) => {
      if (result.status === "denied") {
        setHint(
          "Ohne Zugriff auf Kamera bzw. Fotos geht's leider nicht. Du kannst ihn in den Einstellungen erlauben.",
        );
        return;
      }
      if (result.status === "ok") {
        setHint(null);
        if (kind === "after") {
          vibrate("success");
        }
        void queryClient.invalidateQueries({ queryKey: ROOM_PHOTOS_KEY });
      }
    },
    onError: () =>
      setHint(
        "Das Foto konnte nicht gespeichert werden. Versuch es bitte noch einmal.",
      ),
  });

  const removeMutation = useMutation({
    mutationFn: async () => (room ? deleteRoomPhotos(room.id) : undefined),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ROOM_PHOTOS_KEY }),
  });

  const nextKind: PhotoKind =
    photos.before && !photos.after ? "after" : "before";
  const bothTaken = Boolean(photos.before && photos.after);

  const intro = bothTaken
    ? "Sieh dir an, was du geschafft hast! 🤩"
    : photos.before
      ? "Jetzt ein paar Schritte machen – und dann das Nachher-Foto. Das ist der schönste Moment."
      : "Mach ein Vorher-Foto. Später vergleichst du – Fortschritt sehen motiviert enorm.";

  const pick = (source: "camera" | "library") =>
    pickMutation.mutate({ kind: nextKind, source });
  const kindLabel =
    nextKind === "before"
      ? bothTaken
        ? "Neues Vorher-Foto"
        : "Vorher-Foto"
      : "Nachher-Foto";

  return (
    <Modal
      visible={Boolean(room)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Schließen"
        />
        <View style={styles.sheet}>
          <ScrollView>
            <Text style={styles.title}>
              📸 {room?.emoji ?? "🚪"} {room?.name}
            </Text>
            <Text style={styles.intro}>{intro}</Text>

            <View style={styles.compare}>
              <PhotoSlot label="Vorher" photo={photos.before} />
              <PhotoSlot label="Nachher" photo={photos.after} />
            </View>

            {pickMutation.isPending ? (
              <ActivityIndicator color={colors.white} style={styles.spinner} />
            ) : (
              <View style={styles.actions}>
                {Platform.OS !== "web" ? (
                  <TouchableOpacity
                    onPress={() => pick("camera")}
                    style={[styles.button, styles.primary]}
                  >
                    <Text style={styles.primaryText}>
                      📷 {kindLabel} aufnehmen
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => pick("library")}
                  style={[
                    styles.button,
                    Platform.OS === "web" ? styles.primary : styles.secondary,
                  ]}
                >
                  <Text
                    style={
                      Platform.OS === "web"
                        ? styles.primaryText
                        : styles.secondaryText
                    }
                  >
                    🖼️ {kindLabel}{" "}
                    {Platform.OS === "web" ? "wählen" : "aus der Galerie"}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {hint ? <Text style={styles.hint}>👉 {hint}</Text> : null}
            <Text style={styles.privacy}>
              🔒 Deine Fotos bleiben nur auf diesem Gerät.
            </Text>

            <View style={styles.footer}>
              {photos.before ? (
                <TouchableOpacity
                  onPress={() =>
                    confirmAction(
                      "Fotos löschen?",
                      "Die Fotos dieses Raums werden vom Gerät entfernt.",
                      "Löschen",
                      () => removeMutation.mutate(),
                    )
                  }
                >
                  <Text style={styles.deleteText}>Fotos löschen</Text>
                </TouchableOpacity>
              ) : (
                <View />
              )}
              <TouchableOpacity onPress={onClose}>
                <Text style={styles.closeText}>Fertig</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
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
    maxHeight: "90%",
  },
  title: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "900",
  },
  intro: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  compare: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  slot: {
    flex: 1,
  },
  photo: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  placeholderEmoji: {
    fontSize: 28,
    opacity: 0.5,
  },
  slotLabel: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 6,
  },
  spinner: {
    marginTop: 18,
  },
  actions: {
    marginTop: 16,
    gap: 8,
  },
  button: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  primary: {
    backgroundColor: colors.white,
  },
  primaryText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  secondary: {
    backgroundColor: colors.surface,
  },
  secondaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  hint: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 12,
  },
  privacy: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 12,
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 18,
  },
  deleteText: {
    color: colors.textFaint,
    fontSize: 13,
  },
  closeText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "800",
  },
});
