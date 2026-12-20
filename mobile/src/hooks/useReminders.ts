import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  loadReminderSettings,
  ReminderSettings,
  saveReminderSettings,
  syncReminders,
} from "../utils/reminders";

export const REMINDERS_KEY = ["reminder-settings"];

export const useReminderSettings = () => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: REMINDERS_KEY,
    queryFn: loadReminderSettings,
    staleTime: Infinity,
  });
  const mutation = useMutation({
    mutationFn: async (settings: ReminderSettings) => {
      await saveReminderSettings(settings);
      return settings;
    },
    onSuccess: (settings) => queryClient.setQueryData(REMINDERS_KEY, settings),
  });
  return {
    settings: query.data,
    isLoaded: query.isSuccess,
    save: mutation.mutateAsync,
  };
};

// Plant die Erinnerungen neu, sobald sich Einstellungen oder „heute erledigt“ ändern.
export const useReminderSync = (doneToday: number | undefined) => {
  const { settings } = useReminderSettings();
  useEffect(() => {
    if (!settings || doneToday === undefined) {
      return;
    }
    syncReminders(settings, doneToday).catch((error) => {
      console.warn("Erinnerungen konnten nicht geplant werden", error);
    });
  }, [settings, doneToday]);
};
