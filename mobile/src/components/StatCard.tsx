import { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

type StatCardProps = {
  label: string;
  value: ReactNode;
  accentColor?: string;
};

export const StatCard = ({
  label,
  value,
  accentColor = colors.primary,
}: StatCardProps) => (
  <View style={[styles.card, { backgroundColor: `${accentColor}26` }]}>
    <Text style={styles.label} numberOfLines={1}>
      {label}
    </Text>
    <Text style={styles.value}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
  },
  label: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: colors.textSoft,
  },
  value: {
    fontSize: 24,
    fontWeight: "600",
    color: colors.white,
    marginTop: 4,
  },
});
