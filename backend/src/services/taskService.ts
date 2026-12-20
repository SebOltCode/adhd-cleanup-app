import { AppDataSource } from "../data-source";
import { Task } from "../models/Task";
import { TaskProgress } from "../models/TaskProgress";
import { addDays, DAY_MS, startOfDay } from "../utils/date";

/**
 * Wiederkehrende Aufgaben:
 * - Eine Aufgabe ist fällig, wenn sie nie erledigt wurde oder ihr `dueAt` erreicht ist
 *   (Tagesbeginn des Abhakens + `frequencyDays` des Bereichs).
 * - „Frische“ einer Aufgabe: 100 % direkt nach dem Abhaken, 50 % wenn sie wieder fällig wird,
 *   0 % nach dem doppelten Intervall. Nie erledigte Aufgaben starten bei 40 %.
 * - Raum-Zustand = Durchschnitt der Frische aller wiederkehrenden Aufgaben im Raum.
 * - Einmalige eigene Aufgaben (`item.metadata.oneOff`) sind nach dem Abhaken erledigt und
 *   zählen nicht in den Raum-Zustand.
 */

const NEVER_DONE_FRESHNESS = 0.4;

export type TaskState = {
  task: Task;
  progress: TaskProgress | null;
  due: boolean;
  dueAt: Date | null;
  freshness: number;
  completedToday: boolean;
  deferredToday: boolean;
  oneOff: boolean;
  custom: boolean;
};

const itemFlags = (task: Task) => {
  const metadata = task.group.item.metadata ?? {};
  return { oneOff: metadata.oneOff === true, custom: metadata.custom === true };
};

export const computeDueAt = (completedAt: Date, frequencyDays: number) =>
  addDays(startOfDay(completedAt), frequencyDays);

const computeState = (
  task: Task,
  progress: TaskProgress | null,
  now: Date,
): TaskState => {
  const todayStart = startOfDay(now);
  const frequencyDays = Math.max(1, task.group.item.frequencyDays ?? 7);
  const lastDone =
    progress?.completed && progress.completedAt
      ? new Date(progress.completedAt)
      : null;

  const flags = itemFlags(task);

  if (!lastDone) {
    return {
      ...flags,
      task,
      progress,
      due: true,
      dueAt: null,
      freshness: NEVER_DONE_FRESHNESS,
      completedToday: false,
      deferredToday: Boolean(
        progress?.lastAttemptedAt &&
        new Date(progress.lastAttemptedAt) >= todayStart,
      ),
    };
  }

  if (flags.oneOff) {
    return {
      ...flags,
      task,
      progress,
      due: false,
      dueAt: null,
      freshness: 1,
      completedToday: lastDone >= todayStart,
      deferredToday: false,
    };
  }

  const dueAt = progress?.dueAt
    ? new Date(progress.dueAt)
    : computeDueAt(lastDone, frequencyDays);
  const ageDays = (now.getTime() - lastDone.getTime()) / DAY_MS;
  const freshness = Math.min(1, Math.max(0, 1 - ageDays / (2 * frequencyDays)));
  const completedToday = lastDone >= todayStart;
  const due = dueAt <= now;

  return {
    ...flags,
    task,
    progress,
    due,
    dueAt,
    freshness,
    completedToday,
    deferredToday:
      due &&
      Boolean(
        progress?.lastAttemptedAt &&
        new Date(progress.lastAttemptedAt) >= todayStart,
      ) &&
      !completedToday,
  };
};

export const loadTaskStates = async (
  userId: string,
  now = new Date(),
): Promise<TaskState[]> => {
  const tasks = await AppDataSource.getRepository(Task).find({
    where: { group: { item: { room: { user: { id: userId } } } } },
    relations: { group: { item: { room: true } } },
  });
  const progressEntries = await AppDataSource.getRepository(TaskProgress).find({
    where: { user: { id: userId } },
    relations: { task: true },
  });
  const progressByTask = new Map(
    progressEntries.map((entry) => [entry.task.id, entry]),
  );

  return tasks.map((task) =>
    computeState(task, progressByTask.get(task.id) ?? null, now),
  );
};

export const getTaskState = async (
  userId: string,
  taskId: string,
  now = new Date(),
) =>
  (await loadTaskStates(userId, now)).find(
    (state) => state.task.id === taskId,
  ) ?? null;

export type RoomHealth = {
  id: string;
  name: string;
  emoji?: string;
  health: number;
  dueCount: number;
  taskCount: number;
};

export const computeRoomHealth = (states: TaskState[]): RoomHealth[] => {
  const byRoom = new Map<string, TaskState[]>();
  for (const state of states) {
    const roomId = state.task.group.item.room.id;
    byRoom.set(roomId, [...(byRoom.get(roomId) ?? []), state]);
  }

  return [...byRoom.values()]
    .map((roomStates) => {
      const room = roomStates[0].task.group.item.room;
      const recurring = roomStates.filter((state) => !state.oneOff);
      const healthStates = recurring.length > 0 ? recurring : roomStates;
      const average =
        healthStates.reduce((sum, state) => sum + state.freshness, 0) /
        healthStates.length;
      return {
        id: room.id,
        name: room.name,
        emoji: room.emoji,
        health: Math.round(average * 100),
        dueCount: roomStates.filter((state) => state.due).length,
        taskCount: roomStates.length,
      };
    })
    .sort((a, b) => a.health - b.health || a.name.localeCompare(b.name));
};

export type NextTaskOptions = {
  skipAttemptedToday?: boolean;
  excludeTaskId?: string;
  // Energie-Level: nur Aufgaben bis zu dieser Dauer vorschlagen.
  maxMinutes?: number;
};

const fitsEnergy = (state: TaskState, maxMinutes?: number) =>
  maxMinutes === undefined || state.task.expectedDurationMinutes <= maxMinutes;

/**
 * Reihenfolge:
 * 1. Bereiche, in denen heute schon ein Schritt erledigt wurde (angefangene Runde fertig machen).
 * 2. Selbst angelegte Aufgaben („Was nervt dich gerade?“).
 * 3. Raum mit dem schlechtesten Zustand zuerst.
 * 4. Innerhalb eines Bereichs Schritt für Schritt.
 */
export const pickNextTask = (
  states: TaskState[],
  options: NextTaskOptions = {},
) => {
  const roomHealth = new Map(
    computeRoomHealth(states).map((room) => [room.id, room.health]),
  );
  const itemsInProgress = new Set(
    states
      .filter((state) => state.completedToday)
      .map((state) => state.task.group.item.id),
  );

  const candidates = states.filter(
    (state) =>
      state.due &&
      state.task.id !== options.excludeTaskId &&
      fitsEnergy(state, options.maxMinutes) &&
      !(options.skipAttemptedToday && state.deferredToday),
  );

  candidates.sort((a, b) => {
    const itemA = a.task.group.item;
    const itemB = b.task.group.item;
    const progressA = itemsInProgress.has(itemA.id) ? 0 : 1;
    const progressB = itemsInProgress.has(itemB.id) ? 0 : 1;
    const customA = a.custom ? 0 : 1;
    const customB = b.custom ? 0 : 1;
    return (
      progressA - progressB ||
      customA - customB ||
      (roomHealth.get(itemA.room.id) ?? 0) -
        (roomHealth.get(itemB.room.id) ?? 0) ||
      itemA.room.name.localeCompare(itemB.room.name) ||
      itemA.name.localeCompare(itemB.name) ||
      itemA.id.localeCompare(itemB.id) ||
      a.task.group.sequence - b.task.group.sequence ||
      a.task.sequence - b.task.sequence
    );
  });

  const next = candidates[0];
  if (!next) {
    return null;
  }

  // Für die Fortschrittsanzeige „Schritt 2 von 3“ in der App.
  const stepsInGroup = states.filter(
    (state) => state.task.group.id === next.task.group.id,
  ).length;
  return { ...next.task, stepsInGroup };
};

export const getNextTaskForUser = async (
  userId: string,
  options: NextTaskOptions = {},
) => pickNextTask(await loadTaskStates(userId), options);

export const countPendingTasksForUser = async (userId: string) =>
  (await loadTaskStates(userId)).filter((state) => state.due).length;

export const loadNextTaskWithCount = async (
  userId: string,
  options: { excludeTaskId?: string; maxMinutes?: number } = {},
) => {
  const { excludeTaskId, maxMinutes } = options;
  const states = await loadTaskStates(userId);
  const pendingCount = states.filter((state) => state.due).length;
  const nextTask =
    pickNextTask(states, {
      skipAttemptedToday: true,
      excludeTaskId,
      maxMinutes,
    }) ??
    // Ist außer der ausgeschlossenen Aufgabe nichts mehr offen, bleibt sie die nächste Aufgabe.
    (excludeTaskId
      ? pickNextTask(states, { skipAttemptedToday: true, maxMinutes })
      : null);

  // Wie viele Schritte heute machbar wären, aber fürs gewählte Energie-Level zu lang sind.
  const tooLongCount =
    maxMinutes === undefined
      ? 0
      : states.filter(
          (state) =>
            state.due && !state.deferredToday && !fitsEnergy(state, maxMinutes),
        ).length;

  return { nextTask, pendingCount, tooLongCount };
};
