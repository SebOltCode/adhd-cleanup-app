import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

export type EnergyLevel = "low" | "normal" | "power";

export const ENERGY_OPTIONS: {
  level: EnergyLevel;
  emoji: string;
  label: string;
  hint: string;
  maxMinutes?: number;
}[] = [
  {
    level: "low",
    emoji: "🪫",
    label: "Wenig",
    hint: "nur 2-Minuten-Schritte",
    maxMinutes: 2,
  },
  {
    level: "normal",
    emoji: "🔋",
    label: "Okay",
    hint: "Schritte bis 5 Minuten",
    maxMinutes: 5,
  },
  { level: "power", emoji: "⚡", label: "Power", hint: "alles, was ansteht" },
];

export const energyOption = (level: EnergyLevel | null) =>
  ENERGY_OPTIONS.find((option) => option.level === level) ?? null;

const STORAGE_KEY = "adhd-cleanup/energy";
const todayKey = () => new Date().toDateString();

/**
 * Energie-Level gilt nur für heute – morgen fragt die App wieder (ohne Zwang: man kann die Frage überspringen).
 */
export const useEnergy = () => {
  const [level, setLevel] = useState<EnergyLevel | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) {
          return;
        }
        const stored = JSON.parse(raw) as { day: string; level: EnergyLevel };
        if (stored.day === todayKey()) {
          setLevel(stored.level);
        }
      })
      .catch(() => undefined)
      .finally(() => setIsLoaded(true));
  }, []);

  const chooseLevel = useCallback((next: EnergyLevel) => {
    setLevel(next);
    void AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ day: todayKey(), level: next }),
    );
  }, []);

  const maxMinutes = energyOption(level)?.maxMinutes;

  return { level, isLoaded, chooseLevel, maxMinutes };
};
