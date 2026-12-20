import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

/**
 * Vorher-/Nachher-Fotos je Raum. Bleiben ausschließlich auf dem Gerät – nichts geht an den Server.
 */

export type PhotoKind = "before" | "after";
export type RoomPhoto = { uri: string; takenAt: string };
export type RoomPhotos = Partial<Record<PhotoKind, RoomPhoto>>;
type PhotoStore = Record<string, RoomPhotos>;

const STORAGE_KEY = "adhd-cleanup/room-photos";
// Im Browser landen Fotos im localStorage – klein halten.
const WEB_MAX_SIZE = 720;

const isWeb = Platform.OS === "web";

export const loadPhotoStore = async (): Promise<PhotoStore> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PhotoStore) : {};
  } catch {
    return {};
  }
};

const savePhotoStore = (store: PhotoStore) =>
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(store));

// Browser: Bild verkleinern und als data-URI speichern (blob-URLs überleben kein Neuladen).
const shrinkForWeb = (source: string) =>
  new Promise<string>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => {
      const scale = Math.min(
        1,
        WEB_MAX_SIZE / Math.max(image.width, image.height),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Canvas nicht verfügbar"));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    image.onerror = () => reject(new Error("Bild konnte nicht gelesen werden"));
    image.src = source;
  });

const photoDirectory = () => {
  const directory = new Directory(Paths.document, "room-photos");
  if (!directory.exists) {
    directory.create({ intermediates: true });
  }
  return directory;
};

// Native: aus dem Cache in den Dokumente-Ordner kopieren, damit das System es nicht wegräumt.
const persistNative = (sourceUri: string, roomId: string, kind: PhotoKind) => {
  const target = new File(
    photoDirectory(),
    `${roomId}-${kind}-${Date.now()}.jpg`,
  );
  new File(sourceUri).copy(target);
  return target.uri;
};

const removeNative = (uri?: string) => {
  if (isWeb || !uri) {
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Datei schon weg – nichts zu tun.
  }
};

export type PickResult =
  | { status: "ok"; photos: RoomPhotos }
  | { status: "cancelled" }
  | { status: "denied" };

export const takeRoomPhoto = async (
  roomId: string,
  kind: PhotoKind,
  source: "camera" | "library",
): Promise<PickResult> => {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.6,
  };
  let result: ImagePicker.ImagePickerResult;
  if (source === "camera" && !isWeb) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return { status: "denied" };
    }
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    if (!isWeb) {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        return { status: "denied" };
      }
    }
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets?.[0]) {
    return { status: "cancelled" };
  }

  const asset = result.assets[0];
  const uri = isWeb
    ? await shrinkForWeb(asset.uri)
    : persistNative(asset.uri, roomId, kind);
  const store = await loadPhotoStore();
  const current = store[roomId] ?? {};
  const next: RoomPhotos = {
    ...current,
    [kind]: { uri, takenAt: new Date().toISOString() },
  };
  // Neues Vorher-Foto = neuer Vergleich: altes Nachher-Foto passt nicht mehr dazu.
  if (kind === "before") {
    removeNative(current.before?.uri);
    removeNative(current.after?.uri);
    delete next.after;
  } else {
    removeNative(current.after?.uri);
  }
  store[roomId] = next;
  await savePhotoStore(store);
  return { status: "ok", photos: next };
};

export const deleteRoomPhotos = async (roomId: string) => {
  const store = await loadPhotoStore();
  removeNative(store[roomId]?.before?.uri);
  removeNative(store[roomId]?.after?.uri);
  delete store[roomId];
  await savePhotoStore(store);
};
