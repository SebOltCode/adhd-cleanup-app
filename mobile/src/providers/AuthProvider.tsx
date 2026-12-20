import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import axios from "axios";
import { describeApiError, isUnauthorizedError } from "../api/errors";
import { showMessage } from "../utils/dialogs";
import { UserDto } from "../types/api";

export type UserProfile = UserDto;

type AuthContextValue = {
  token: string | null;
  user: UserProfile | null;
  apiBaseUrl: string;
  isReady: boolean;
  startAsGuest: (displayName?: string, rooms?: string[]) => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  upgradeAccount: (input: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<number>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = "adhd-cleanup/auth";
const BACKEND_PORT = 4000;
const REQUEST_TIMEOUT = 10000;

// Die Server-Adresse ist bewusst keine Nutzereinstellung (hürdenfreier Einstieg):
// EXPO_PUBLIC_API_URL für feste Server, sonst der Rechner, auf dem Metro läuft.
// In Expo Go läuft Metro auf dem Entwicklungsrechner – dessen IP ist meist auch die Backend-IP.
const getDevServerHostUrl = () => {
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(":")[0];
  return host ? `http://${host}:${BACKEND_PORT}` : undefined;
};

const getDefaultBaseUrl = () =>
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ??
  process.env.EXPO_PUBLIC_API_URL ??
  getDevServerHostUrl() ??
  `http://localhost:${BACKEND_PORT}`;

const API_BASE_URL = getDefaultBaseUrl().replace(/\/+$/, "");

type StoredState = {
  token: string | null;
  user: UserProfile | null;
};

type AuthResponse = {
  token: string;
  user: UserProfile;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isReady, setIsReady] = useState(false);
  const apiBaseUrl = API_BASE_URL;

  useEffect(() => {
    const restore = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredState;
          setToken(parsed.token);
          setUser(parsed.user);
        }
      } catch (error) {
        console.warn("Konnte Auth-Status nicht wiederherstellen", error);
      } finally {
        setIsReady(true);
      }
    };

    void restore();
  }, []);

  const persistState = useCallback(async (nextState: StoredState) => {
    setToken(nextState.token);
    setUser(nextState.user);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  }, []);

  const authenticateWith = useCallback(
    async (
      path: string,
      body: object,
      errorTitle: string,
      fallbackMessage: string,
    ) => {
      try {
        const response = await axios.post<AuthResponse>(path, body, {
          baseURL: apiBaseUrl,
          timeout: REQUEST_TIMEOUT,
        });
        queryClient.clear();
        await persistState({
          token: response.data.token,
          user: response.data.user,
        });
      } catch (error) {
        console.warn(errorTitle, error);
        showMessage(errorTitle, describeApiError(error, fallbackMessage));
        throw error;
      }
    },
    [apiBaseUrl, persistState, queryClient],
  );

  const startAsGuest = useCallback(
    (displayName?: string, rooms?: string[]) =>
      authenticateWith(
        "/api/auth/guest",
        { displayName: displayName?.trim() || undefined, rooms },
        "Start fehlgeschlagen",
        "Bitte versuche es gleich noch einmal.",
      ),
    [authenticateWith],
  );

  const login = useCallback(
    ({ email, password }: { email: string; password: string }) =>
      authenticateWith(
        "/api/auth/login",
        { email: email.trim().toLowerCase(), password },
        "Login fehlgeschlagen",
        "E-Mail oder Passwort stimmt nicht.",
      ),
    [authenticateWith],
  );

  const upgradeAccount = useCallback(
    async ({
      email,
      password,
      displayName,
    }: {
      email: string;
      password: string;
      displayName?: string;
    }) => {
      const response = await axios.post<{ user: UserProfile; bonus: number }>(
        "/api/auth/upgrade",
        {
          email: email.trim().toLowerCase(),
          password,
          displayName: displayName?.trim() || undefined,
        },
        {
          baseURL: apiBaseUrl,
          timeout: REQUEST_TIMEOUT,
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      await persistState({ token, user: response.data.user });
      void queryClient.invalidateQueries();
      return response.data.bonus;
    },
    [apiBaseUrl, persistState, queryClient, token],
  );

  const logout = useCallback(async () => {
    queryClient.clear();
    await persistState({ token: null, user: null });
  }, [persistState, queryClient]);

  const refreshUser = useCallback(async () => {
    if (!token) {
      return;
    }
    try {
      const response = await axios.get("/api/users/me", {
        baseURL: apiBaseUrl,
        headers: { Authorization: `Bearer ${token}` },
        timeout: REQUEST_TIMEOUT,
      });
      await persistState({ token, user: response.data.user as UserProfile });
    } catch (error) {
      if (isUnauthorizedError(error)) {
        await logout();
        return;
      }
      console.warn("Profil konnte nicht aktualisiert werden", error);
    }
  }, [apiBaseUrl, logout, persistState, token]);

  const value = useMemo(
    () => ({
      token,
      user,
      apiBaseUrl,
      isReady,
      startAsGuest,
      login,
      upgradeAccount,
      logout,
      refreshUser,
    }),
    [
      token,
      user,
      apiBaseUrl,
      isReady,
      startAsGuest,
      login,
      upgradeAccount,
      logout,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth muss innerhalb des AuthProvider verwendet werden");
  }
  return context;
};
