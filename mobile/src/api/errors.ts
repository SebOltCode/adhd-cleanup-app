import axios from "axios";

export const isUnauthorizedError = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 401;

export const describeApiError = (error: unknown, fallback: string) => {
  if (!axios.isAxiosError(error)) {
    return fallback;
  }

  if (!error.response) {
    return "Keine Verbindung zum Server. Prüfe deine Internetverbindung und versuche es gleich noch einmal.";
  }

  const message = (error.response.data as { message?: unknown } | undefined)
    ?.message;
  return typeof message === "string" && message.length > 0 ? message : fallback;
};
