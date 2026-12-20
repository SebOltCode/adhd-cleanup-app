import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "./useApiClient";
import { useAuth } from "../providers/AuthProvider";
import { UserStatsResponse } from "../types/api";

export const USER_STATS_KEY = ["user-stats"];

export const useUserStats = () => {
  const api = useApiClient();
  const { token } = useAuth();

  return useQuery({
    queryKey: USER_STATS_KEY,
    queryFn: async () => {
      const response = await api.get<UserStatsResponse>("/api/users/me");
      return response.data;
    },
    enabled: Boolean(token),
  });
};
