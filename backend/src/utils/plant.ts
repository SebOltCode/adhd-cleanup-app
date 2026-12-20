/**
 * Die Pflanze wächst mit jedem erledigten Schritt (Anzahl im Erledigt-Protokoll).
 * Sie welkt nie: Pausen werden nicht bestraft – sie wartet einfach, bis es weitergeht.
 */
export const PLANT_STAGES = [
  { minSteps: 0, name: "Samen", emoji: "🌰" },
  { minSteps: 1, name: "Keimling", emoji: "🌱" },
  { minSteps: 5, name: "Sprössling", emoji: "🌱" },
  { minSteps: 12, name: "Pflänzchen", emoji: "🌿" },
  { minSteps: 25, name: "Busch", emoji: "🪴" },
  { minSteps: 45, name: "Knospen", emoji: "🌷" },
  { minSteps: 75, name: "Blüte", emoji: "🌸" },
  { minSteps: 120, name: "Blütenmeer", emoji: "💐" },
] as const;

export const DEFAULT_PLANT_NAME = "Fleur";

export const plantFor = (steps: number, name?: string | null) => {
  let stage = 0;
  PLANT_STAGES.forEach((entry, index) => {
    if (steps >= entry.minSteps) {
      stage = index;
    }
  });
  const current = PLANT_STAGES[stage];
  const next = PLANT_STAGES[stage + 1] ?? null;
  const growth = next
    ? (steps - current.minSteps) / (next.minSteps - current.minSteps)
    : 1;
  return {
    name: name?.trim() || DEFAULT_PLANT_NAME,
    steps,
    stage,
    maxStage: PLANT_STAGES.length - 1,
    stageName: current.name,
    emoji: current.emoji,
    // Fortschritt innerhalb der Stufe (0–1), damit die Pflanze auch zwischen den Stufen sichtbar wächst.
    growth: Math.round(growth * 100) / 100,
    nextStageName: next?.name ?? null,
    stepsToNext: next ? next.minSteps - steps : 0,
  };
};

export type PlantDto = ReturnType<typeof plantFor>;
