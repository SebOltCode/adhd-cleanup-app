import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import {
  ROOM_PRESET_KEYS,
  seedDefaultContentForUser,
} from "../seeds/defaultData";
import { User } from "../models/User";
import { createToken } from "../utils/jwt";
import { asyncHandler } from "../utils/asyncHandler";
import { toUserDto } from "../utils/userDto";

const router = Router();

// Bonus fürs Sichern des Gast-Fortschritts – auch das ist ein kleiner Erfolg.
export const SAVE_PROGRESS_BONUS_XP = 20;
const XP_PER_LEVEL = 100;

const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(6);
const displayNameSchema = z.string().trim().min(2).max(40);

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});

// Raum-Auswahl aus dem Onboarding; unbekannte Schlüssel werden abgelehnt.
const roomKeysSchema = z
  .array(
    z
      .string()
      .refine((key) => ROOM_PRESET_KEYS.includes(key), "Unbekannter Raum"),
  )
  .min(1)
  .max(ROOM_PRESET_KEYS.length)
  .optional();

const createUserWithDefaults = (
  data: Pick<User, "email" | "passwordHash" | "displayName" | "isGuest">,
  roomKeys?: string[],
) =>
  AppDataSource.transaction(async (manager) => {
    const savedUser = await manager.save(User, manager.create(User, data));
    await seedDefaultContentForUser(manager, savedUser, roomKeys);
    return savedUser;
  });

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }

    const { email, password, displayName } = parsed.data;
    const existingUser = await AppDataSource.getRepository(User).findOne({
      where: { email },
    });
    if (existingUser) {
      return res.status(409).json({ message: "E-Mail bereits registriert" });
    }

    const createdUser = await createUserWithDefaults({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      displayName,
      isGuest: false,
    });

    return res.status(201).json({
      token: createToken(createdUser.id),
      user: toUserDto(createdUser),
    });
  }),
);

const guestSchema = z
  .object({
    displayName: z.string().trim().max(40).optional(),
    rooms: roomKeysSchema,
  })
  .default({});

// Ein-Klick-Start ohne E-Mail und Passwort.
router.post(
  "/guest",
  asyncHandler(async (req, res) => {
    const parsed = guestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }

    const name = parsed.data.displayName;
    const createdUser = await createUserWithDefaults(
      {
        email: `gast-${randomUUID()}@gast.local`,
        // Gäste melden sich nur per Token an; das Passwort ist zufällig und wird nirgends angezeigt.
        passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 10),
        displayName: name && name.length >= 2 ? name : "du",
        isGuest: true,
      },
      parsed.data.rooms,
    );

    return res.status(201).json({
      token: createToken(createdUser.id),
      user: toUserDto(createdUser),
    });
  }),
);

const upgradeSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema.optional(),
});

// Gast-Account in einen normalen Account umwandeln – der gesamte Fortschritt bleibt erhalten.
router.post(
  "/upgrade",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = upgradeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }

    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    if (!user.isGuest) {
      return res
        .status(409)
        .json({ message: "Dein Fortschritt ist bereits gesichert" });
    }

    const userRepository = AppDataSource.getRepository(User);
    const { email, password, displayName } = parsed.data;
    const emailTaken = await userRepository.findOne({ where: { email } });
    if (emailTaken) {
      return res.status(409).json({ message: "E-Mail bereits registriert" });
    }

    user.email = email;
    user.passwordHash = await bcrypt.hash(password, 10);
    user.displayName = displayName ?? user.displayName;
    user.isGuest = false;
    user.experience += SAVE_PROGRESS_BONUS_XP;
    user.level = Math.max(1, Math.floor(user.experience / XP_PER_LEVEL) + 1);
    const savedUser = await userRepository.save(user);

    return res.json({
      user: toUserDto(savedUser),
      bonus: SAVE_PROGRESS_BONUS_XP,
    });
  }),
);

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }

    const { email, password } = parsed.data;
    const user = await AppDataSource.getRepository(User).findOne({
      where: { email },
    });

    if (
      !user ||
      user.isGuest ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      return res.status(401).json({ message: "E-Mail oder Passwort falsch" });
    }

    return res.json({ token: createToken(user.id), user: toUserDto(user) });
  }),
);

export default router;
