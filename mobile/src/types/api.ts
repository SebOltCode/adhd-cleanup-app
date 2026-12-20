export type TaskGroupDto = {
  id: string;
  title: string;
  description?: string | null;
  sequence: number;
};

export type TaskDto = {
  id: string;
  description: string;
  expectedDurationMinutes: number;
  sequence: number;
  rewardPoints: number;
  stepsInGroup?: number;
  group: {
    id: string;
    title: string;
    sequence: number;
    item: {
      id: string;
      name: string;
      icon?: string | null;
      room: {
        id: string;
        name: string;
        emoji?: string | null;
      };
    };
  };
};

export type NextTaskResponse = {
  task: TaskDto | null;
  pendingCount: number;
  // Schritte, die fürs gewählte Energie-Level zu lang sind.
  tooLongCount?: number;
};

export type CompleteTaskResponse = {
  message: string;
  reward: number;
  focusBonus: number;
  user: {
    id: string;
    level: number;
    experience: number;
    streak: number;
  };
  room: {
    id: string;
    name: string;
    emoji?: string | null;
    healthBefore: number;
    healthAfter: number;
  };
  nextDueAt: string | null;
  achievements: AchievementDto[];
  rewardsReached: RewardDto[];
  savedByJoker: boolean;
  plant?: PlantDto;
  plantGrew?: PlantDto | null;
  nextTask: TaskDto | null;
  pendingCount: number;
  tooLongCount?: number;
};

export type DeferTaskResponse = {
  message: string;
  deferredTaskId: string;
  nextTask: TaskDto | null;
  pendingCount: number;
  tooLongCount?: number;
};

export type WeekOverviewEntry = {
  day: string;
  count: number;
};

export type UserDto = {
  id: string;
  email: string | null;
  displayName: string;
  level: number;
  experience: number;
  streak: number;
  isGuest: boolean;
};

export type UserStatsResponse = {
  user: UserDto;
  stats: {
    roomsCount: number;
    pendingCount: number;
    totalCompleted: number;
    completedThisWeek: number;
    weekOverview: WeekOverviewEntry[];
    homeHealth: number;
    plant: PlantDto;
    streakJoker: { available: boolean; lastUsedFor: string | null };
  };
};

export type RoomHealthDto = {
  id: string;
  name: string;
  emoji?: string | null;
  health: number;
  dueCount: number;
  taskCount: number;
};

export type RoomOverviewResponse = {
  rooms: RoomHealthDto[];
};

export type RoomTemplateDto = {
  key: string;
  name: string;
  emoji?: string | null;
  isDefault: boolean;
  taskCount: number;
};

export type BreakdownStepDto = {
  description: string;
  minutes: number;
};

export type BreakdownResponse = {
  breakdown: {
    title: string;
    emoji: string;
    steps: BreakdownStepDto[];
    source: "ai" | "template";
  };
  aiAvailable: boolean;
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

export type AchievementsResponse = {
  achievements: AchievementDto[];
  unlockedCount: number;
};

export type RewardDto = {
  id: string;
  title: string;
  emoji: string;
  targetXp: number;
  xpNeeded: number;
  xpEarned: number;
  xpLeft: number;
  reached: boolean;
  redeemedAt: string | null;
};

export type PlantDto = {
  name: string;
  steps: number;
  stage: number;
  maxStage: number;
  stageName: string;
  emoji: string;
  growth: number;
  nextStageName: string | null;
  stepsToNext: number;
};

export type TogetherMemberDto = {
  displayName: string;
  isYou: boolean;
  isHost: boolean;
  active: boolean;
  stepsDone: number;
};

export type TogetherSessionDto = {
  code: string;
  endsAt: string;
  minutesLeft: number;
  isHost: boolean;
  members: TogetherMemberDto[];
  totalSteps: number;
};

export type TogetherResponse = {
  session: TogetherSessionDto | null;
  needsName?: boolean;
};
