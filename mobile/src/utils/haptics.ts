import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

// Kurzes Vibrations-Feedback (im Browser stumm).
export const vibrate = (type: "success" | "light") => {
  if (Platform.OS === "web") {
    return;
  }
  if (type === "success") {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
};
