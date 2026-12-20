import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ENERGY_OPTIONS, EnergyLevel, energyOption } from "../hooks/useEnergy";
import { colors } from "../theme";

type EnergyPickerProps = {
  onChoose: (level: EnergyLevel) => void;
};

// Große Frage-Karte: einmal am Tag, drei Antworten, keine falsche Wahl.
export const EnergyPicker = ({ onChoose }: EnergyPickerProps) => (
  <View style={styles.card}>
    <Text style={styles.title}>Wie viel Energie hast du heute?</Text>
    <Text style={styles.subtitle}>
      Jede Antwort ist okay – auch wenig zählt. 💜
    </Text>
    <View style={styles.row}>
      {ENERGY_OPTIONS.map((option) => (
        <TouchableOpacity
          key={option.level}
          onPress={() => onChoose(option.level)}
          style={styles.option}
          accessibilityRole="button"
          accessibilityLabel={`${option.label}: ${option.hint}`}
        >
          <Text style={styles.emoji}>{option.emoji}</Text>
          <Text style={styles.label}>{option.label}</Text>
          <Text style={styles.hint}>{option.hint}</Text>
        </TouchableOpacity>
      ))}
    </View>
  </View>
);

type EnergyChipProps = {
  level: EnergyLevel;
  onPress: () => void;
};

export const EnergyChip = ({ level, onPress }: EnergyChipProps) => {
  const option = energyOption(level);
  if (!option) {
    return null;
  }
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.chip}
      accessibilityLabel="Energie-Level ändern"
    >
      <Text style={styles.chipText}>
        {option.emoji} {option.label}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceFaint,
    borderWidth: 1,
    borderColor: colors.borderFaint,
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
  },
  title: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "800",
  },
  subtitle: {
    color: colors.textFaint,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  option: {
    flex: 1,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  emoji: {
    fontSize: 28,
  },
  label: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 6,
  },
  hint: {
    color: colors.textFaint,
    fontSize: 11,
    textAlign: "center",
    marginTop: 2,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
});
