import { Router } from "express";
import { z } from "zod";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { TaskCompletion } from "../models/TaskCompletion";
import { TaskProgress } from "../models/TaskProgress";
import { User } from "../models/User";
import { Item } from "../models/Item";
import { Room } from "../models/Room";
import { Task } from "../models/Task";
import { TaskGroup } from "../models/TaskGroup";
import {
  breakDownTask,
  isAiBreakdownAvailable,
} from "../services/breakdownService";
import { asyncHandler } from "../utils/asyncHandler";
import { calculateStreakDetails } from "../utils/stats";
import { addDays, startOfDay } from "../utils/date";
import { Reward } from "../models/Reward";
import { syncAchievements } from "../services/achievementService";
import { toRewardDto } from "./rewards";
import { plantFor } from "../utils/plant";
import {
  computeDueAt,
  computeRoomHealth,
  getTaskState,
  loadNextTaskWithCount,
  loadTaskStates,
} from "../services/taskService";

const router = Router();

// Belohnung, wenn eine Aufgabe über den Fokus-Timer erledigt wurde.
export const FOCUS_BONUS_XP = 5;
const XP_PER_LEVEL = 100;

const taskParamsSchema = z.object({
  taskId: z.string().uuid(),
});
// `maxMinutes` = Energie-Level des Tages (🪫 2 / 🔋 5 / ⚡ ohne Grenze).
const energySchema = z.object({
  maxMinutes: z.coerce.number().int().min(1).max(120).optional(),
});
const nextTaskQuerySchema = energySchema.extend({
  exclude: z.string().uuid().optional(),
});
const readEnergy = (query: unknown) => {
  const parsed = energySchema.safeParse(query);
  return parsed.success ? parsed.data.maxMinutes : undefined;
};
const completeBodySchema = z
  .object({
    focusBonus: z.boolean().optional(),
  })
  .default({});

router.get(
  "/next",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }

    const queryParsed = nextTaskQuerySchema.safeParse(req.query);
    if (!queryParsed.success) {
      return res.status(400).json({
        message: "Ungültige Anfrage",
        issues: queryParsed.error.issues,
      });
    }

    const { nextTask, pendingCount, tooLongCount } =
      await loadNextTaskWithCount(user.id, {
        excludeTaskId: queryParsed.data.exclude,
        maxMinutes: queryParsed.data.maxMinutes,
      });

    return res.json({ task: nextTask, pendingCount, tooLongCount });
  }),
);

router.post(
  "/:taskId/defer",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const paramsParsed = taskParamsSchema.safeParse(req.params);

    if (!paramsParsed.success) {
      return res.status(400).json({
        message: "Ungültige Task-ID",
        issues: paramsParsed.error.issues,
      });
    }

    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }

    const state = await getTaskState(user.id, paramsParsed.data.taskId);
    if (!state) {
      return res.status(404).json({ message: "Aufgabe nicht gefunden" });
    }
    if (!state.due) {
      return res.status(409).json({ message: "Aufgabe ist bereits erledigt" });
    }

    const progressRepository = AppDataSource.getRepository(TaskProgress);
    const progress =
      state.progress ??
      progressRepository.create({ user, task: state.task, completed: false });
    progress.lastAttemptedAt = new Date();
    await progressRepository.save(progress);

    const { nextTask, pendingCount, tooLongCount } =
      await loadNextTaskWithCount(user.id, {
        maxMinutes: readEnergy(req.query),
      });

    return res.json({
      message: "Aufgabe für heute zurückgestellt",
      deferredTaskId: state.task.id,
      nextTask,
      pendingCount,
      tooLongCount,
    });
  }),
);

router.post(
  "/:taskId/complete",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const paramsParsed = taskParamsSchema.safeParse(req.params);
    const bodyParsed = completeBodySchema.safeParse(req.body ?? {});

    if (!paramsParsed.success || !bodyParsed.success) {
      return res.status(400).json({ message: "Ungültige Anfrage" });
    }

    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }

    const now = new Date();
    const statesBefore = await loadTaskStates(user.id, now);
    const state = statesBefore.find(
      (entry) => entry.task.id === paramsParsed.data.taskId,
    );
    if (!state) {
      return res.status(404).json({ message: "Aufgabe nicht gefunden" });
    }

    const { task } = state;
    const room = task.group.item.room;
    const healthBefore =
      computeRoomHealth(statesBefore).find((entry) => entry.id === room.id)
        ?.health ?? 0;

    // Nicht fällig = in dieser Runde schon erledigt (z. B. Doppeltipp) → keine XP doppelt vergeben.
    const alreadyCompleted = !state.due;
    const focusBonus = !alreadyCompleted && Boolean(bodyParsed.data.focusBonus);
    const reward = alreadyCompleted
      ? 0
      : task.rewardPoints + (focusBonus ? FOCUS_BONUS_XP : 0);

    const xpBefore = user.experience;
    let savedByJoker = false;
    const updatedUser = await AppDataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const userToUpdate = await userRepository.findOneOrFail({
        where: { id: user.id },
      });

      if (alreadyCompleted) {
        return userToUpdate;
      }

      const progressRepository = manager.getRepository(TaskProgress);
      const completionRepository = manager.getRepository(TaskCompletion);

      const progress =
        state.progress ?? progressRepository.create({ user, task });
      progress.completed = true;
      progress.completedAt = now;
      progress.lastAttemptedAt = now;
      progress.dueAt = computeDueAt(now, task.group.item.frequencyDays);
      progress.rewardCollected = reward;
      await progressRepository.save(progress);

      await completionRepository.save(
        completionRepository.create({
          user,
          task,
          completedAt: now,
          reward,
          focusBonus,
          roomName: room.name,
        }),
      );

      userToUpdate.experience += reward;
      userToUpdate.level = Math.max(
        1,
        Math.floor(userToUpdate.experience / XP_PER_LEVEL) + 1,
      );

      const recentCompletions = await completionRepository.find({
        where: { user: { id: user.id } },
        order: { completedAt: "DESC" },
        take: 500,
      });
      const streakDetails = calculateStreakDetails(
        recentCompletions.map((entry) => entry.completedAt),
        now,
      );
      userToUpdate.streak = streakDetails.streak;
      // Erster Schritt heute nach einem ausgelassenen Tag: der Joker hat die Serie gerettet.
      const yesterday = addDays(startOfDay(now), -1).getTime();
      const todayCount = recentCompletions.filter(
        (entry) =>
          startOfDay(entry.completedAt).getTime() === startOfDay(now).getTime(),
      ).length;
      savedByJoker =
        todayCount === 1 &&
        streakDetails.protectedDays.some((day) => day.getTime() === yesterday);

      return userRepository.save(userToUpdate);
    });

    // Abzeichen und Belohnungen, die mit diesem Schritt erreicht wurden – für die Jubel-Animation.
    const { newlyUnlocked } = alreadyCompleted
      ? { newlyUnlocked: [] }
      : await syncAchievements(updatedUser);
    const rewardsReached = alreadyCompleted
      ? []
      : (
          await AppDataSource.getRepository(Reward).find({
            where: { user: { id: user.id } },
          })
        )
          .filter(
            (entry) =>
              !entry.redeemedAt &&
              entry.targetXp > xpBefore &&
              entry.targetXp <= updatedUser.experience,
          )
          .map((entry) => toRewardDto(entry, updatedUser.experience));

    // Pflanze: neue Stufe erreicht? Dann feiern wir das mit.
    const stepsAfter = await AppDataSource.getRepository(TaskCompletion).count({
      where: { user: { id: user.id } },
    });
    const plantAfter = plantFor(stepsAfter, updatedUser.plantName);
    const plantBefore = plantFor(stepsAfter - (alreadyCompleted ? 0 : 1));
    const plantGrew = plantAfter.stage > plantBefore.stage ? plantAfter : null;

    const statesAfter = await loadTaskStates(user.id);
    const healthAfter =
      computeRoomHealth(statesAfter).find((entry) => entry.id === room.id)
        ?.health ?? healthBefore;
    const { nextTask, pendingCount, tooLongCount } =
      await loadNextTaskWithCount(user.id, {
        maxMinutes: readEnergy(req.query),
      });

    return res.json({
      message: alreadyCompleted
        ? "Aufgabe war bereits erledigt"
        : "Aufgabe abgeschlossen",
      reward,
      focusBonus: focusBonus ? FOCUS_BONUS_XP : 0,
      user: {
        id: updatedUser.id,
        level: updatedUser.level,
        experience: updatedUser.experience,
        streak: updatedUser.streak,
      },
      room: {
        id: room.id,
        name: room.name,
        emoji: room.emoji,
        healthBefore,
        healthAfter,
      },
      nextDueAt: state.oneOff
        ? null
        : alreadyCompleted
          ? state.dueAt
          : computeDueAt(now, task.group.item.frequencyDays),
      achievements: newlyUnlocked,
      rewardsReached,
      savedByJoker,
      plant: plantAfter,
      plantGrew,
      nextTask,
      pendingCount,
      tooLongCount,
    });
  }),
);

const breakdownSchema = z.object({
  text: z.string().trim().min(3).max(300),
});

// „Was nervt dich gerade?“ → Vorschlag für Mini-Schritte (noch nichts gespeichert).
router.post(
  "/breakdown",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = breakdownSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Beschreib kurz, was dich nervt (mind. 3 Zeichen)." });
    }
    const breakdown = await breakDownTask(parsed.data.text);
    return res.json({ breakdown, aiAvailable: isAiBreakdownAvailable() });
  }),
);

const customTaskSchema = z.object({
  title: z.string().trim().min(2).max(40),
  emoji: z.string().trim().max(8).optional(),
  roomId: z.string().uuid().optional(),
  // null = einmalig, sonst alle X Tage wiederholen.
  repeatDays: z.number().int().min(1).max(60).nullable().default(null),
  steps: z
    .array(
      z.object({
        description: z.string().trim().min(2).max(120),
        minutes: z.number().int().min(1).max(30),
      }),
    )
    .min(1)
    .max(10),
});

const CUSTOM_ROOM = { name: "Eigene Aufgaben", emoji: "✨" };
const XP_PER_MINUTE = 3;

router.post(
  "/custom",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = customTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const { title, emoji, roomId, repeatDays, steps } = parsed.data;

    const item = await AppDataSource.transaction(async (manager) => {
      let room = roomId
        ? await manager.findOne(Room, {
            where: { id: roomId, user: { id: user.id } },
          })
        : await manager.findOne(Room, {
            where: { name: CUSTOM_ROOM.name, user: { id: user.id } },
          });
      if (roomId && !room) {
        return null;
      }
      if (!room) {
        room = await manager.save(
          Room,
          manager.create(Room, { ...CUSTOM_ROOM, user }),
        );
      }

      const savedItem = await manager.save(
        Item,
        manager.create(Item, {
          name: title,
          icon: emoji,
          frequencyDays: repeatDays ?? 7,
          metadata: { custom: true, oneOff: repeatDays === null },
          room,
        }),
      );
      const group = await manager.save(
        TaskGroup,
        manager.create(TaskGroup, { title, sequence: 1, item: savedItem }),
      );
      let sequence = 1;
      for (const step of steps) {
        await manager.save(
          Task,
          manager.create(Task, {
            description: step.description,
            expectedDurationMinutes: step.minutes,
            rewardPoints: Math.min(25, 5 + step.minutes * XP_PER_MINUTE),
            sequence,
            group,
          }),
        );
        sequence += 1;
      }
      return {
        id: savedItem.id,
        name: savedItem.name,
        roomId: room.id,
        roomName: room.name,
      };
    });

    if (!item) {
      return res.status(404).json({ message: "Raum nicht gefunden" });
    }
    return res.status(201).json({ item, stepCount: steps.length });
  }),
);

export default router;
