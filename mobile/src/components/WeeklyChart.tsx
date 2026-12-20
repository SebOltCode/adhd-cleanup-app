import { StyleSheet, Text, View } from "react-native";
import { WeekOverviewEntry } from "../types/api";
import { colors } from "../theme";

type WeeklyChartProps = {
  data: WeekOverviewEntry[];
};

const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

// Eigene Kürzel statt toLocaleDateString: Hermes liefert je nach Gerät keine deutschen Locale-Daten.
const formatWeekday = (isoDate: string) => WEEKDAYS[new Date(isoDate).getDay()];

const BAR_HEIGHT = 128;

export const WeeklyChart = ({ data }: WeeklyChartProps) => {
  const max = Math.max(...data.map((entry) => entry.count), 1);

  return (
    <View style={styles.row}>
      {data.map((entry) => (
        <View key={entry.day} style={styles.column}>
          <View style={styles.track}>
            <View
              style={[styles.bar, { height: (entry.count / max) * BAR_HEIGHT }]}
            />
          </View>
          <Text style={styles.weekday}>{formatWeekday(entry.day)}</Text>
          <Text style={styles.count}>{entry.count}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 24,
  },
  column: {
    flex: 1,
    alignItems: "center",
  },
  track: {
    width: 28,
    height: BAR_HEIGHT,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: colors.surface,
    justifyContent: "flex-end",
  },
  bar: {
    width: "100%",
    borderRadius: 999,
    backgroundColor: colors.dopamine,
  },
  weekday: {
    marginTop: 8,
    color: colors.textSoft,
    fontSize: 12,
    textTransform: "uppercase",
  },
  count: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "600",
  },
});
