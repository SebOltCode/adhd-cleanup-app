import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { AchievementsResponse, RewardDto } from "../types/api";
import { useApiClient } from "./useApiClient";

export const ACHIEVEMENTS_KEY = ["achievements"];
export const REWARDS_KEY = ["rewards"];

export const useAchievements = () => {
  const api = useApiClient();
  const { token } = useAuth();
  return useQuery({
    queryKey: ACHIEVEMENTS_KEY,
    queryFn: async () =>
      (await api.get<AchievementsResponse>("/api/users/achievements")).data,
    enabled: Boolean(token),
  });
};

export const useRewards = () => {
  const api = useApiClient();
  const { token } = useAuth();
  return useQuery({
    queryKey: REWARDS_KEY,
    queryFn: async () =>
      (await api.get<{ rewards: RewardDto[] }>("/api/rewards")).data.rewards,
    enabled: Boolean(token),
  });
};
