import { create } from "zustand";
import { persist } from "zustand/middleware";

interface Profile {
  id: string;
  nickname: string;
  avatar: string;
  theme: string;
  language: string;
  age_group: string | null;
  xp: number;
  level: number;
  streak_days: number;
}

interface GameSession {
  id: string;
  game_id: string;
  difficulty: number;
  score: number;
  hits: number;
  attempts: number;
  duration_seconds: number;
  status: string;
  reaction_ms: number;
  created_at: string;
}

interface AppState {
  user: {
    id: string;
    username: string;
    role: string;
    email?: string;
    csrf: string;
  } | null;
  profiles: Profile[];
  selectedProfileId: string | null;
  analytics: any | null;
  gameSessions: GameSession[];
  notifications: any[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  message: string | null;

  setUser: (user: AppState["user"]) => void;
  setProfiles: (profiles: Profile[]) => void;
  setSelectedProfile: (id: string) => void;
  setAnalytics: (analytics: any) => void;
  setGameSessions: (sessions: GameSession[]) => void;
  addGameSession: (session: GameSession) => void;
  setNotifications: (notifications: any[]) => void;
  addNotification: (notification: any) => void;
  setUnreadCount: (count: number) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setMessage: (message: string | null) => void;
  clearAuth: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      profiles: [],
      selectedProfileId: null,
      analytics: null,
      gameSessions: [],
      notifications: [],
      unreadCount: 0,
      isLoading: false,
      error: null,
      message: null,

      setUser: (user) => set({ user }),
      setProfiles: (profiles) => set({ profiles }),
      setSelectedProfile: (selectedProfileId) => set({ selectedProfileId }),
      setAnalytics: (analytics) => set({ analytics }),
      setGameSessions: (gameSessions) => set({ gameSessions }),
      addGameSession: (session) => set((state) => ({ gameSessions: [session, ...state.gameSessions] })),
      setNotifications: (notifications) => set({ notifications }),
      addNotification: (notification) =>
        set((state) => ({
          notifications: [notification, ...state.notifications],
          unreadCount: state.unreadCount + 1,
        })),
      setUnreadCount: (unreadCount) => set({ unreadCount }),
      setLoading: (isLoading) => set({ isLoading }),
      setError: (error) => set({ error }),
      setMessage: (message) => set({ message }),
      clearAuth: () =>
        set({
          user: null,
          profiles: [],
          selectedProfileId: null,
          analytics: null,
          gameSessions: [],
          notifications: [],
          unreadCount: 0,
        }),
    }),
    {
      name: "amblyplay-store",
      partialize: (state) => ({
        user: state.user,
        profiles: state.profiles,
        selectedProfileId: state.selectedProfileId,
      }),
    }
  )
);