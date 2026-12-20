import axios, { AxiosInstance } from "axios";
import { useMemo } from "react";
import { useAuth } from "../providers/AuthProvider";
import { isUnauthorizedError } from "./errors";

export const useApiClient = (): AxiosInstance => {
  const { apiBaseUrl, token, logout } = useAuth();

  return useMemo(() => {
    const instance = axios.create({
      baseURL: apiBaseUrl,
      timeout: 10000,
    });

    instance.interceptors.request.use((config) => {
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // Abgelaufener Token oder gelöschter User: zurück zum Setup-Screen statt endlos Fehler anzuzeigen.
    instance.interceptors.response.use(undefined, async (error) => {
      if (isUnauthorizedError(error)) {
        await logout();
      }
      return Promise.reject(error);
    });

    return instance;
  }, [apiBaseUrl, token, logout]);
};
