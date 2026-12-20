import { Router } from "express";
import { z } from "zod";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { Reward } from "../models/Reward";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

export const toRewardDto = (reward: Reward, experience: number) => {
  const span = Math.max(1, reward.targetXp - reward.startXp);
  const earned = Math.min(span, Math.max(0, experience - reward.startXp));
  return {
    id: reward.id,
    title: reward.title,
    emoji: reward.emoji ?? "🎁",
    targetXp: reward.targetXp,
    xpNeeded: span,
    xpEarned: earned,
    xpLeft: span - earned,
    reached: experience >= reward.targetXp,
    redeemedAt: reward.redeemedAt
      ? new Date(reward.redeemedAt).toISOString()
      : null,
  };
};

const listRewards = async (userId: string) =>
  AppDataSource.getRepository(Reward).find({
    where: { user: { id: userId } },
    order: { createdAt: "ASC" },
  });

router.get(
  "/",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const rewards = await listRewards(user.id);
    // Offene zuerst (nach Nähe zum Ziel), eingelöste ans Ende.
    const dtos = rewards
      .map((reward) => toRewardDto(reward, user.experience))
      .sort(
        (a, b) =>
          Number(Boolean(a.redeemedAt)) - Number(Boolean(b.redeemedAt)) ||
          a.xpLeft - b.xpLeft,
      );
    return res.json({ rewards: dtos });
  }),
);

const createSchema = z.object({
  title: z.string().trim().min(2).max(60),
  emoji: z.string().trim().max(8).optional(),
  // Wie viele XP ab jetzt bis zur Belohnung.
  xp: z.number().int().min(10).max(5000),
});

const MAX_OPEN_REWARDS = 10;

router.post(
  "/",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const open = (await listRewards(user.id)).filter(
      (reward) => !reward.redeemedAt,
    );
    if (open.length >= MAX_OPEN_REWARDS) {
      return res
        .status(409)
        .json({
          message: "Erst eine Belohnung einlösen, dann eine neue anlegen 😉",
        });
    }

    const repository = AppDataSource.getRepository(Reward);
    const reward = await repository.save(
      repository.create({
        user,
        title: parsed.data.title,
        emoji: parsed.data.emoji,
        startXp: user.experience,
        targetXp: user.experience + parsed.data.xp,
      }),
    );
    return res
      .status(201)
      .json({ reward: toRewardDto(reward, user.experience) });
  }),
);

const paramsSchema = z.object({ rewardId: z.string().uuid() });

const findOwnReward = async (req: AuthenticatedRequest) => {
  const parsed = paramsSchema.safeParse(req.params);
  if (!parsed.success || !req.currentUser) {
    return null;
  }
  return AppDataSource.getRepository(Reward).findOne({
    where: { id: parsed.data.rewardId, user: { id: req.currentUser.id } },
  });
};

router.post(
  "/:rewardId/redeem",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const reward = await findOwnReward(req);
    const user = req.currentUser;
    if (!reward || !user) {
      return res.status(404).json({ message: "Belohnung nicht gefunden" });
    }
    if (reward.redeemedAt) {
      return res
        .status(409)
        .json({ message: "Schon eingelöst – hoffentlich war's schön!" });
    }
    if (user.experience < reward.targetXp) {
      return res
        .status(409)
        .json({
          message: `Noch ${reward.targetXp - user.experience} XP bis dahin`,
        });
    }
    // XP werden nicht abgezogen: Belohnungen sind ein Geschenk, kein Shop.
    reward.redeemedAt = new Date();
    await AppDataSource.getRepository(Reward).save(reward);
    return res.json({ reward: toRewardDto(reward, user.experience) });
  }),
);

router.delete(
  "/:rewardId",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const reward = await findOwnReward(req);
    if (!reward) {
      return res.status(404).json({ message: "Belohnung nicht gefunden" });
    }
    await AppDataSource.getRepository(Reward).remove(reward);
    return res.status(204).send();
  }),
);

export default router;
