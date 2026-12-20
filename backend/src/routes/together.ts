import { randomInt } from "crypto";
import { Router } from "express";
import { Between, IsNull, MoreThan } from "typeorm";
import { z } from "zod";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { CleanSession } from "../models/CleanSession";
import { CleanSessionMember } from "../models/CleanSessionMember";
import { TaskCompletion } from "../models/TaskCompletion";
import { User } from "../models/User";
import { asyncHandler } from "../utils/asyncHandler";

/**
 * „Gemeinsam aufräumen“ (Body Doubling): Wer gleichzeitig mit jemandem aufräumt, bleibt leichter dran.
 * Eine Runde hat einen 6-stelligen Code, ist zeitlich begrenzt und zeigt nur Anzeigenamen und Schritt-Zahlen.
 */

const router = Router();

// Ohne leicht verwechselbare Zeichen (0/O, 1/I/L).
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const MAX_MEMBERS = 8;
// Gilt als „gerade dabei“, wenn die App in dieser Zeit nachgefragt hat.
const ACTIVE_WINDOW_MS = 45_000;

const createCode = () =>
  Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join("");

const nameSchema = z.string().trim().min(2).max(20);

const startSchema = z.object({
  minutes: z
    .union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)])
    .default(30),
  displayName: nameSchema.optional(),
});

const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/),
  displayName: nameSchema.optional(),
});

// Gäste heißen standardmäßig „du“ – für andere braucht es einen echten Namen.
const needsName = (user: User) =>
  user.displayName.trim().toLowerCase() === "du";

const applyName = async (user: User, displayName?: string) => {
  if (displayName) {
    user.displayName = displayName;
    await AppDataSource.getRepository(User).save(user);
  }
};

const activeMembership = (userId: string) =>
  AppDataSource.getRepository(CleanSessionMember).findOne({
    where: {
      user: { id: userId },
      leftAt: IsNull(),
      session: { endedAt: IsNull(), endsAt: MoreThan(new Date()) },
    },
    relations: { session: { host: true } },
  });

const leaveAll = async (userId: string) => {
  const repository = AppDataSource.getRepository(CleanSessionMember);
  const open = await repository.find({
    where: { user: { id: userId }, leftAt: IsNull() },
  });
  if (open.length) {
    const now = new Date();
    open.forEach((member) => {
      member.leftAt = now;
    });
    await repository.save(open);
  }
};

const toSessionDto = async (session: CleanSession, viewerId: string) => {
  const members = await AppDataSource.getRepository(CleanSessionMember).find({
    where: { session: { id: session.id }, leftAt: IsNull() },
    relations: { user: true },
    order: { joinedAt: "ASC" },
  });
  const completionRepository = AppDataSource.getRepository(TaskCompletion);
  const now = Date.now();
  const sessionEnd = new Date(
    Math.min(now, new Date(session.endsAt).getTime()),
  );

  const memberDtos = await Promise.all(
    members.map(async (member) => ({
      displayName: member.user.displayName,
      isYou: member.user.id === viewerId,
      isHost: member.user.id === session.host.id,
      active: now - new Date(member.lastSeenAt).getTime() < ACTIVE_WINDOW_MS,
      stepsDone: await completionRepository.count({
        where: {
          user: { id: member.user.id },
          completedAt: Between(new Date(member.joinedAt), sessionEnd),
        },
      }),
    })),
  );

  return {
    code: session.code,
    endsAt: new Date(session.endsAt).toISOString(),
    minutesLeft: Math.max(
      0,
      Math.ceil((new Date(session.endsAt).getTime() - now) / 60_000),
    ),
    isHost: session.host.id === viewerId,
    members: memberDtos,
    totalSteps: memberDtos.reduce((sum, member) => sum + member.stepsDone, 0),
  };
};

router.get(
  "/current",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const membership = await activeMembership(user.id);
    if (!membership) {
      return res.json({ session: null, needsName: needsName(user) });
    }
    membership.lastSeenAt = new Date();
    await AppDataSource.getRepository(CleanSessionMember).save(membership);
    return res.json({
      session: await toSessionDto(membership.session, user.id),
      needsName: needsName(user),
    });
  }),
);

router.post(
  "/",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = startSchema.safeParse(req.body ?? {});
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }
    await applyName(user, parsed.data.displayName);
    if (needsName(user)) {
      return res
        .status(400)
        .json({
          message:
            "Wie sollen die anderen dich sehen? Gib bitte einen Namen an.",
        });
    }

    await leaveAll(user.id);
    const now = new Date();
    const sessionRepository = AppDataSource.getRepository(CleanSession);
    let session: CleanSession | null = null;
    // Kollisionen sind extrem selten – zur Sicherheit ein paar Versuche.
    for (let attempt = 0; attempt < 5 && !session; attempt += 1) {
      const code = createCode();
      const exists = await sessionRepository.findOne({ where: { code } });
      if (!exists) {
        session = await sessionRepository.save(
          sessionRepository.create({
            code,
            host: user,
            endsAt: new Date(now.getTime() + parsed.data.minutes * 60_000),
          }),
        );
      }
    }
    if (!session) {
      return res
        .status(503)
        .json({ message: "Bitte versuche es gleich noch einmal." });
    }
    const memberRepository = AppDataSource.getRepository(CleanSessionMember);
    await memberRepository.save(
      memberRepository.create({
        session,
        user,
        joinedAt: now,
        lastSeenAt: now,
      }),
    );
    return res
      .status(201)
      .json({ session: await toSessionDto(session, user.id) });
  }),
);

router.post(
  "/join",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = joinSchema.safeParse(req.body ?? {});
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Der Code hat 6 Zeichen, z. B. K7P2QX." });
    }
    const session = await AppDataSource.getRepository(CleanSession).findOne({
      where: {
        code: parsed.data.code,
        endedAt: IsNull(),
        endsAt: MoreThan(new Date()),
      },
      relations: { host: true },
    });
    if (!session) {
      return res
        .status(404)
        .json({
          message:
            "Diese Runde gibt es nicht (mehr). Frag nach einem neuen Code.",
        });
    }
    await applyName(user, parsed.data.displayName);
    if (needsName(user)) {
      return res
        .status(400)
        .json({
          message:
            "Wie sollen die anderen dich sehen? Gib bitte einen Namen an.",
        });
    }

    const memberRepository = AppDataSource.getRepository(CleanSessionMember);
    const members = await memberRepository.find({
      where: { session: { id: session.id } },
      relations: { user: true },
    });
    const existing = members.find((member) => member.user.id === user.id);
    if (
      !existing &&
      members.filter((member) => !member.leftAt).length >= MAX_MEMBERS
    ) {
      return res
        .status(409)
        .json({ message: `Die Runde ist voll (max. ${MAX_MEMBERS}).` });
    }

    await leaveAll(user.id);
    const now = new Date();
    if (existing) {
      // Wieder beitreten: Schritte seit dem ersten Beitritt zählen weiter.
      existing.leftAt = null;
      existing.lastSeenAt = now;
      await memberRepository.save(existing);
    } else {
      await memberRepository.save(
        memberRepository.create({
          session,
          user,
          joinedAt: now,
          lastSeenAt: now,
        }),
      );
    }
    return res.json({ session: await toSessionDto(session, user.id) });
  }),
);

router.post(
  "/leave",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const membership = await activeMembership(user.id);
    await leaveAll(user.id);
    if (membership) {
      const remaining = await AppDataSource.getRepository(
        CleanSessionMember,
      ).count({
        where: { session: { id: membership.session.id }, leftAt: IsNull() },
      });
      if (remaining === 0) {
        membership.session.endedAt = new Date();
        await AppDataSource.getRepository(CleanSession).save(
          membership.session,
        );
      }
    }
    return res.status(204).send();
  }),
);

export default router;
