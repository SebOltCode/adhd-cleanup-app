import { StyleSheet, View } from "react-native";
import { colors } from "../theme";

export const healthColor = (health: number) => {
  if (health >= 70) {
    return colors.success;
  }
  if (health >= 40) {
    return colors.gold;
  }
  return colors.flame;
};

export const healthLabel = (health: number) => {
  if (health >= 85) {
    return "✨ Blitzblank";
  }
  if (health >= 70) {
    return "😊 Ordentlich";
  }
  if (health >= 40) {
    return "🙂 Geht so";
  }
  return "😬 Braucht Liebe";
};

type HealthBarProps = {
  health: number;
  height?: number;
};

export const HealthBar = ({ health, height = 10 }: HealthBarProps) => (
  <View style={[styles.track, { height, borderRadius: height / 2 }]}>
    <View
      style={[
        styles.fill,
        {
          width: `${Math.max(3, Math.min(100, health))}%`,
          backgroundColor: healthColor(health),
          borderRadius: height / 2,
        },
      ]}
    />
  </View>
);

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
});
