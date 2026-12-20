import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../providers/AuthProvider";
import { RoomTemplateDto } from "../types/api";
import { colors } from "../theme";

export const ROOM_TEMPLATES_KEY = ["room-templates"];

// Vorlagen sind öffentlich (auch vor dem Start ohne Account abrufbar).
export const useRoomTemplates = () => {
  const { apiBaseUrl } = useAuth();
  return useQuery({
    queryKey: ROOM_TEMPLATES_KEY,
    queryFn: async () => {
      const response = await axios.get<{ templates: RoomTemplateDto[] }>(
        "/api/rooms/templates",
        {
          baseURL: apiBaseUrl,
          timeout: 10000,
        },
      );
      return response.data.templates;
    },
    staleTime: Infinity,
  });
};

type RoomTilesProps = {
  templates: RoomTemplateDto[] | undefined;
  isLoading?: boolean;
  selected: string[];
  onToggle: (key: string) => void;
  disabledKeys?: string[];
};

// Kacheln zum Antippen: „Ich habe …“
export const RoomTiles = ({
  templates,
  isLoading,
  selected,
  onToggle,
  disabledKeys = [],
}: RoomTilesProps) => {
  if (isLoading) {
    return <ActivityIndicator color={colors.white} style={styles.spinner} />;
  }

  return (
    <View style={styles.grid}>
      {(templates ?? []).map((template) => {
        const disabled = disabledKeys.includes(template.key);
        const active = selected.includes(template.key) || disabled;
        return (
          <TouchableOpacity
            key={template.key}
            disabled={disabled}
            onPress={() => onToggle(template.key)}
            style={[
              styles.tile,
              active && styles.tileActive,
              disabled && styles.tileDisabled,
            ]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active, disabled }}
            accessibilityLabel={template.name}
          >
            <Text style={styles.emoji}>{template.emoji ?? "🚪"}</Text>
            <Text style={styles.name}>{template.name}</Text>
            <Text style={styles.meta}>
              {disabled
                ? "schon da"
                : active
                  ? "✓ dabei"
                  : `${template.taskCount} Schritte`}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  spinner: {
    marginVertical: 24,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  tile: {
    width: "31%",
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 18,
    backgroundColor: colors.surfaceFaint,
    borderWidth: 2,
    borderColor: colors.borderFaint,
  },
  tileActive: {
    backgroundColor: "rgba(255,144,232,0.16)",
    borderColor: colors.dopamine,
  },
  tileDisabled: {
    opacity: 0.5,
  },
  emoji: {
    fontSize: 28,
  },
  name: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 6,
    textAlign: "center",
  },
  meta: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
});
