import { Router } from "express";
import { z } from "zod";
import { AppDataSource } from "../data-source";
import {
  authenticate,
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { Room } from "../models/Room";
import { Item } from "../models/Item";
import { TaskGroup } from "../models/TaskGroup";
import { Task } from "../models/Task";
import { asyncHandler } from "../utils/asyncHandler";
import {
  DEFAULT_ROOM_KEYS,
  DEFAULT_ROOM_PRESETS,
  seedRoomFromPreset,
} from "../seeds/defaultData";
import { computeRoomHealth, loadTaskStates } from "../services/taskService";

const router = Router();

router.get(
  "/templates",
  asyncHandler(async (_req, res) => {
    res.json({
      templates: DEFAULT_ROOM_PRESETS.map((preset) => ({
        key: preset.key,
        name: preset.name,
        emoji: preset.emoji,
        isDefault: DEFAULT_ROOM_KEYS.includes(preset.key),
        taskCount: preset.items.reduce(
          (sum, item) =>
            sum +
            item.taskGroups.reduce(
              (groupSum, group) => groupSum + group.tasks.length,
              0,
            ),
          0,
        ),
      })),
    });
  }),
);

router.get(
  "/overview",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const rooms = computeRoomHealth(await loadTaskStates(user.id));
    res.json({ rooms });
  }),
);

router.get(
  "/",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const roomRepository = AppDataSource.getRepository(Room);
    const rooms = await roomRepository.find({
      where: { user: { id: user.id } },
      relations: {
        items: { taskGroups: { tasks: true } },
      },
      order: {
        name: "ASC",
        items: {
          name: "ASC",
          taskGroups: {
            sequence: "ASC",
            tasks: { sequence: "ASC" },
          },
        },
      },
    });

    res.json({ rooms });
  }),
);

const createRoomSchema = z.object({
  name: z.string().min(2),
  emoji: z.string().min(1).max(4).optional(),
  configuration: z
    .object({
      windows: z.number().min(0).max(10).optional(),
      sinks: z.number().min(0).max(5).optional(),
      devices: z.number().min(0).max(10).optional(),
      notes: z.string().max(200).optional(),
    })
    .optional(),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        icon: z.string().optional(),
        frequencyDays: z.number().min(1).max(30).default(7),
        taskGroups: z
          .array(
            z.object({
              title: z.string().min(1),
              description: z.string().optional(),
              sequence: z.number().min(1).optional(),
              tasks: z
                .array(
                  z.object({
                    description: z.string().min(1),
                    expectedDurationMinutes: z
                      .number()
                      .min(1)
                      .max(120)
                      .default(5),
                    rewardPoints: z.number().min(1).max(100).default(10),
                    sequence: z.number().min(1).optional(),
                  }),
                )
                .nonempty(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

router.post(
  "/",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createRoomSchema.safeParse(req.body);

    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Ungültige Daten", issues: parsed.error.issues });
    }

    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const { name, emoji, configuration, items } = parsed.data;

    const createdRoom = await AppDataSource.transaction(async (manager) => {
      const roomRepository = manager.getRepository(Room);
      const itemRepository = manager.getRepository(Item);
      const taskGroupRepository = manager.getRepository(TaskGroup);
      const taskRepository = manager.getRepository(Task);

      const room = roomRepository.create({ name, emoji, configuration, user });
      const currentRoom = await roomRepository.save(room);

      for (const item of items) {
        const savedItem = await itemRepository.save(
          itemRepository.create({
            name: item.name,
            icon: item.icon,
            frequencyDays: item.frequencyDays,
            room: currentRoom,
          }),
        );

        let groupSequence = 1;
        for (const group of item.taskGroups) {
          const savedGroup = await taskGroupRepository.save(
            taskGroupRepository.create({
              title: group.title,
              description: group.description,
              sequence: group.sequence ?? groupSequence,
              item: savedItem,
            }),
          );
          groupSequence += 1;

          let taskSequence = 1;
          for (const task of group.tasks) {
            await taskRepository.save(
              taskRepository.create({
                description: task.description,
                expectedDurationMinutes: task.expectedDurationMinutes,
                rewardPoints: task.rewardPoints,
                sequence: task.sequence ?? taskSequence,
                group: savedGroup,
              }),
            );
            taskSequence += 1;
          }
        }
      }

      return currentRoom;
    });

    const roomRepository = AppDataSource.getRepository(Room);
    const populatedRoom = await roomRepository.findOne({
      where: { id: createdRoom.id },
      relations: {
        items: { taskGroups: { tasks: true } },
      },
    });

    return res.status(201).json({ room: populatedRoom });
  }),
);

const fromTemplateSchema = z.object({ key: z.string().min(1) });

router.post(
  "/from-template",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = fromTemplateSchema.safeParse(req.body);
    const preset = parsed.success
      ? DEFAULT_ROOM_PRESETS.find((entry) => entry.key === parsed.data.key)
      : undefined;
    if (!preset) {
      return res.status(400).json({ message: "Unbekannte Raum-Vorlage" });
    }
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }

    const exists = await AppDataSource.getRepository(Room).findOne({
      where: { name: preset.name, user: { id: user.id } },
    });
    if (exists) {
      return res.status(409).json({ message: `${preset.name} gibt es schon` });
    }

    const room = await AppDataSource.transaction((manager) =>
      seedRoomFromPreset(manager, user, preset),
    );
    return res
      .status(201)
      .json({ room: { id: room.id, name: room.name, emoji: room.emoji } });
  }),
);

const roomParamsSchema = z.object({ roomId: z.string().uuid() });

router.delete(
  "/:roomId",
  authenticate,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = roomParamsSchema.safeParse(req.params);
    if (!parsed.success) {
      return res.status(400).json({ message: "Ungültige Raum-ID" });
    }
    const user = req.currentUser;
    if (!user) {
      return res.status(401).json({ message: "Nicht authentifiziert" });
    }
    const roomRepository = AppDataSource.getRepository(Room);
    const room = await roomRepository.findOne({
      where: { id: parsed.data.roomId, user: { id: user.id } },
    });
    if (!room) {
      return res.status(404).json({ message: "Raum nicht gefunden" });
    }
    // Aufgaben, Fortschritt und Protokoll hängen per CASCADE am Raum. XP und Level bleiben erhalten.
    await roomRepository.remove(room);
    return res.status(204).send();
  }),
);

export default router;
