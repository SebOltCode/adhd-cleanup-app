import { addDays, startOfDay } from "./date";

// Montag als Wochenbeginn – der Joker gilt je Kalenderwoche.
export const startOfWeek = (date: Date) => {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() + 6) % 7));
};

export type StreakDetails = {
  streak: number;
  // Tage, an denen der Joker die Serie gerettet hat (neueste zuerst).
  protectedDays: Date[];
  jokerAvailable: boolean;
};

/**
 * Streak = Tage in Folge mit mindestens einem erledigten Schritt.
 * - Heute noch nichts erledigt bricht die Serie nicht (der Tag läuft ja noch).
 * - Streak-Joker: Pro Kalenderwoche darf ein einzelner Tag fehlen, ohne dass die Serie reißt.
 *   Verlorene Serien sind für Menschen mit ADHS ein häufiger Grund, ganz aufzuhören.
 */
export const calculateStreakDetails = (
  completionDates: Date[],
  now = new Date(),
): StreakDetails => {
  const days = new Set(
    completionDates.map((date) => startOfDay(date).getTime()),
  );
  const today = startOfDay(now);
  const usedWeeks = new Set<number>();
  const protectedDays: Date[] = [];
  let streak = 0;

  let cursor = days.has(today.getTime()) ? today : addDays(today, -1);
  // Mehr als ein Jahr zurück muss niemand zählen.
  for (let guard = 0; guard < 400; guard += 1) {
    if (days.has(cursor.getTime())) {
      streak += 1;
      cursor = addDays(cursor, -1);
      continue;
    }
    const week = startOfWeek(cursor).getTime();
    const dayBefore = addDays(cursor, -1);
    // Joker nur für eine einzelne Lücke, und nur wenn davor wirklich eine Serie lief.
    if (!usedWeeks.has(week) && days.has(dayBefore.getTime())) {
      usedWeeks.add(week);
      protectedDays.push(cursor);
      cursor = dayBefore;
      continue;
    }
    break;
  }

  if (streak === 0) {
    return { streak: 0, protectedDays: [], jokerAvailable: true };
  }

  return {
    streak,
    protectedDays,
    jokerAvailable: !usedWeeks.has(startOfWeek(today).getTime()),
  };
};

export const calculateStreak = (completionDates: Date[], now = new Date()) =>
  calculateStreakDetails(completionDates, now).streak;
