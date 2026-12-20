import { EntityManager } from "typeorm";
import { AppDataSource } from "../data-source";
import { TaskCompletion } from "../models/TaskCompletion";
import { User } from "../models/User";
import { UserAchievement } from "../models/UserAchievement";
import { DAY_MS, startOfDay } from "../utils/date";
import { calculateStreakDetails } from "../utils/stats";
import { computeRoomHealth, loadTaskStates } from "./taskService";

/**
 * Abzeichen werden aus den Daten berechnet (Erledigt-Protokoll, Streak, Raum-Zustand) und beim
 * ersten Erreichen als UserAchievement gespeichert. Jedes Abzeichen hat einen Fortschritt,
 * damit man sieht, wie nah man dran ist – auch das motiviert.
 * Bewusst nur positive Abzeichen: nichts, was man verlieren oder „verpassen“ kann.
 */

type AchievementContext = {
  completions: TaskCompletion[];
  streak: number;
  bestDay: number;
  roomCounts: Map<string, number>;
  bestRoomHealth: number;
  focusCount: number;
  customCount: number;
  comeback: boolean;
};

type AchievementDefinition = {
  key: string;
  emoji: string;
  title: string;
  description: string;
  target: number;
  current: (ctx: AchievementContext) => number;
};

const hourOf = (completion: TaskCompletion) =>
  new Date(completion.completedAt).getHours();

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    key: "first_step",
    emoji: "🌱",
    title: "Erster Schritt",
    description: "Den allerersten Mini-Schritt geschafft",
    target: 1,
    current: (ctx) => ctx.completions.length,
  },
  {
    key: "daily_goal",
    emoji: "🎯",
    title: "Tagesziel-Treffer",
    description: "3 Schritte an einem Tag",
    target: 3,
    current: (ctx) => ctx.bestDay,
  },
  {
    key: "streak_3",
    emoji: "🔥",
    title: "Drei am Stück",
    description: "3 Tage Streak",
    target: 3,
    current: (ctx) => ctx.streak,
  },
  {
    key: "streak_7",
    emoji: "🏆",
    title: "Erste Woche",
    description: "7 Tage Streak – Joker zählen mit",
    target: 7,
    current: (ctx) => ctx.streak,
  },
  {
    key: "focus_5",
    emoji: "🎧",
    title: "Fokus-Profi",
    description: "5 Schritte mit dem Fokus-Timer",
    target: 5,
    current: (ctx) => ctx.focusCount,
  },
  {
    key: "kitchen_hero",
    emoji: "🍳",
    title: "Küchen-Held:in",
    description: "10 Schritte in der Küche",
    target: 10,
    current: (ctx) => ctx.roomCounts.get("Küche") ?? 0,
  },
  {
    key: "bath_shine",
    emoji: "🛁",
    title: "Bad-Glanz",
    description: "10 Schritte im Bad",
    target: 10,
    current: (ctx) => ctx.roomCounts.get("Bad") ?? 0,
  },
  {
    key: "early_bird",
    emoji: "🌅",
    title: "Frühaufsteher:in",
    description: "Einen Schritt zwischen 5 und 9 Uhr erledigt",
    target: 1,
    current: (ctx) =>
      ctx.completions.filter((entry) => hourOf(entry) >= 5 && hourOf(entry) < 9)
        .length,
  },
  {
    key: "night_owl",
    emoji: "🦉",
    title: "Nachteule",
    description: "Einen Schritt zwischen 21 und 5 Uhr erledigt",
    target: 1,
    current: (ctx) =>
      ctx.completions.filter(
        (entry) => hourOf(entry) >= 21 || hourOf(entry) < 5,
      ).length,
  },
  {
    key: "chaos_tamer",
    emoji: "💭",
    title: "Chaos bezwungen",
    description: "3 Schritte einer eigenen Aufgabe erledigt",
    target: 3,
    current: (ctx) => ctx.customCount,
  },
  {
    key: "sparkling",
    emoji: "✨",
    title: "Blitzblank",
    description: "Ein Raum bei 85 % Zustand",
    target: 85,
    current: (ctx) => ctx.bestRoomHealth,
  },
  {
    key: "comeback",
    emoji: "💜",
    title: "Comeback",
    description: "Nach 3+ Tagen Pause wieder angefangen – stark!",
    target: 1,
    current: (ctx) => (ctx.comeback ? 1 : 0),
  },
  {
    key: "busy_bee",
    emoji: "🐝",
    title: "Fleißbiene",
    description: "50 Schritte insgesamt",
    target: 50,
    current: (ctx) => ctx.completions.length,
  },
  {
    key: "centurion",
    emoji: "💯",
    title: "Hundert!",
    description: "100 Schritte insgesamt",
    target: 100,
    current: (ctx) => ctx.completions.length,
  },
];

const buildContext = async (
  userId: string,
  manager: EntityManager,
): Promise<AchievementContext> => {
  const completions = await manager.find(TaskCompletion, {
    where: { user: { id: userId } },
    relations: { task: { group: { item: { room: true } } } },
    order: { completedAt: "ASC" },
  });

  const perDay = new Map<number, number>();
  const roomCounts = new Map<string, number>();
  let customCount = 0;
  let comeback = false;
  let previous: Date | null = null;

  for (const completion of completions) {
    const completedAt = new Date(completion.completedAt);
    const dayKey = startOfDay(completedAt).getTime();
    perDay.set(dayKey, (perDay.get(dayKey) ?? 0) + 1);

    const item = completion.task?.group?.item;
    const roomName = completion.roomName ?? item?.room?.name;
    if (roomName) {
      roomCounts.set(roomName, (roomCounts.get(roomName) ?? 0) + 1);
    }
    if (item?.metadata?.custom === true) {
      customCount += 1;
    }
    if (
      previous &&
      startOfDay(completedAt).getTime() - startOfDay(previous).getTime() >=
        4 * DAY_MS
    ) {
      // Mindestens 3 Tage ohne Schritt dazwischen.
      comeback = true;
    }
    previous = completedAt;
  }

  const states = await loadTaskStates(userId);
  const rooms = computeRoomHealth(states);

  return {
    completions,
    streak: calculateStreakDetails(
      completions.map((entry) => entry.completedAt),
    ).streak,
    bestDay: Math.max(0, ...perDay.values()),
    roomCounts,
    bestRoomHealth: Math.max(0, ...rooms.map((room) => room.health)),
    focusCount: completions.filter((entry) => entry.focusBonus).length,
    customCount,
    comeback,
  };
};

export type AchievementDto = {
  key: string;
  emoji: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
  progress: { current: number; target: number };
};

/**
 * Prüft alle Abzeichen, speichert neu erreichte und gibt die komplette Liste plus die neuen zurück.
 */
export const syncAchievements = async (user: User) => {
  const manager = AppDataSource.manager;
  const ctx = await buildContext(user.id, manager);
  const existing = await manager.find(UserAchievement, {
    where: { user: { id: user.id } },
  });
  const unlockedByKey = new Map(existing.map((entry) => [entry.key, entry]));
  const newlyUnlocked: AchievementDto[] = [];

  const list: AchievementDto[] = [];
  for (const definition of ACHIEVEMENTS) {
    const current = Math.min(definition.target, definition.current(ctx));
    let stored = unlockedByKey.get(definition.key);
    if (!stored && current >= definition.target) {
      try {
        stored = await manager.save(
          UserAchievement,
          manager.create(UserAchievement, { user, key: definition.key }),
        );
      } catch {
        // Paralleler Aufruf hat es schon gespeichert (Unique-Index) – dann den vorhandenen Eintrag nehmen.
        stored =
          (await manager.findOne(UserAchievement, {
            where: { user: { id: user.id }, key: definition.key },
          })) ?? undefined;
      }
      if (stored) {
        unlockedByKey.set(definition.key, stored);
      }
    }
    const dto: AchievementDto = {
      key: definition.key,
      emoji: definition.emoji,
      title: definition.title,
      description: definition.description,
      unlocked: Boolean(stored),
      unlockedAt: stored ? new Date(stored.unlockedAt).toISOString() : null,
      progress: {
        current: stored ? definition.target : current,
        target: definition.target,
      },
    };
    if (stored && !existing.some((entry) => entry.key === definition.key)) {
      newlyUnlocked.push(dto);
    }
    list.push(dto);
  }

  return { achievements: list, newlyUnlocked };
};
