import { Router } from "express";
import { MoreThan } from "typeorm";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { TaskCompletion } from "../models/TaskCompletion";
import { User } from "../models/User";
import { asyncHandler } from "../utils/asyncHandler";
import { DAY_MS, startOfDay } from "../utils/date";
import { calculateStreakDetails } from "../utils/stats";
import { syncAchievements } from "../services/achievementService";
import { toUserDto } from "../utils/userDto";
import { plantFor } from "../utils/plant";
import { z } from "zod";
import { computeRoomHealth, loadTaskStates } from "../services/taskService";

const router = Router();

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const completionRepository = AppDataSource.getRepository(TaskCompletion);

    const states = await loadTaskStates(user.id);
    const rooms = computeRoomHealth(states);
    const pendingCount = states.filter((state) => state.due).length;
    const totalCompleted = await completionRepository.count({
      where: { user: { id: user.id } },
    });

    const startSevenDaysAgo = startOfDay(new Date(Date.now() - 6 * DAY_MS));
    const recentCompletions = await completionRepository.find({
      where: {
        user: { id: user.id },
        completedAt: MoreThan(startSevenDaysAgo),
      },
    });

    const weekOverview = Array.from({ length: 7 }).map((_, index) => {
      const day = startOfDay(
        new Date(startSevenDaysAgo.getTime() + index * DAY_MS + DAY_MS / 2),
      );
      const count = recentCompletions.filter(
        (entry) => startOfDay(entry.completedAt).getTime() === day.getTime(),
      ).length;
      return { day: day.toISOString(), count };
    });

    const streakCompletions = await completionRepository.find({
      where: { user: { id: user.id } },
      order: { completedAt: "DESC" },
      take: 500,
    });
    const streakDetails = calculateStreakDetails(
      streakCompletions.map((entry) => entry.completedAt),
    );
    const computedStreak = streakDetails.streak;

    if (user.streak !== computedStreak) {
      user.streak = computedStreak;
      await AppDataSource.getRepository(User).save(user);
    }

    return res.json({
      user: toUserDto(user),
      stats: {
        roomsCount: rooms.length,
        pendingCount,
        totalCompleted,
        completedThisWeek: weekOverview.reduce(
          (sum, day) => sum + day.count,
          0,
        ),
        weekOverview,
        plant: plantFor(totalCompleted, user.plantName),
        streakJoker: {
          available: streakDetails.jokerAvailable,
          // Letzter Tag, den der Joker gerettet hat (für „Dein Joker hat … deine Serie gerettet“).
          lastUsedFor: streakDetails.protectedDays[0]?.toISOString() ?? null,
        },
        homeHealth: rooms.length
          ? Math.round(
              rooms.reduce((sum, room) => sum + room.health, 0) / rooms.length,
            )
          : 0,
      },
    });
  }),
);

const plantNameSchema = z.object({
  name: z.string().trim().min(1).max(24),
});

// Pflanze taufen – ein eigener Name macht sie zu „deiner“ Pflanze.
router.patch(
  "/me/plant",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = plantNameSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({
          message: "Der Name braucht 1 bis 24 Zeichen",
          issues: parsed.error.issues,
        });
    }
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    user.plantName = parsed.data.name;
    await AppDataSource.getRepository(User).save(user);
    const totalCompleted = await AppDataSource.getRepository(
      TaskCompletion,
    ).count({
      where: { user: { id: user.id } },
    });
    return res.json({ plant: plantFor(totalCompleted, user.plantName) });
  }),
);

router.get(
  "/achievements",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const { achievements } = await syncAchievements(user);
    return res.json({
      achievements,
      unlockedCount: achievements.filter((entry) => entry.unlocked).length,
    });
  }),
);

export default router;
