import { IsNull } from "typeorm";
import { AppDataSource } from "../data-source";
import { TaskCompletion } from "../models/TaskCompletion";
import { TaskProgress } from "../models/TaskProgress";
import { computeDueAt } from "../services/taskService";

// Einmalige Übernahme aus der Zeit vor dem Erledigt-Protokoll: alte Erledigungen bekommen
// einen Protokolleintrag und ein Fälligkeitsdatum, damit Statistik und Wiederholung stimmen.
export const backfillCompletions = async () => {
  const progressRepository = AppDataSource.getRepository(TaskProgress);
  const legacyEntries = await progressRepository.find({
    where: { completed: true, dueAt: IsNull() },
    relations: { user: true, task: { group: { item: true } } },
  });

  if (legacyEntries.length === 0) {
    return;
  }

  await AppDataSource.transaction(async (manager) => {
    for (const entry of legacyEntries) {
      const completedAt = entry.completedAt ?? entry.updatedAt;
      entry.dueAt = computeDueAt(
        completedAt,
        entry.task.group.item.frequencyDays,
      );
      await manager.save(TaskProgress, entry);
      await manager.save(
        TaskCompletion,
        manager.create(TaskCompletion, {
          user: entry.user,
          task: entry.task,
          completedAt,
          reward: entry.rewardCollected,
        }),
      );
    }
  });
  console.log(`🗂️ ${legacyEntries.length} ältere Erledigungen übernommen`);
};
