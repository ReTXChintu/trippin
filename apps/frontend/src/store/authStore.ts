import { create } from "zustand";
import type { IUser } from "@/types";

interface AuthState {
  user: IUser | null;
  isLoading: boolean;
  /** No answer from the server, so nobody knows yet whether you are signed in. */
  unreachable: boolean;
  setUser: (user: IUser | null) => void;
  setLoading: (loading: boolean) => void;
  setUnreachable: () => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  unreachable: false,
  setUser: (user) => set({ user, isLoading: false, unreachable: false }),
  setLoading: (isLoading) => set({ isLoading }),
  setUnreachable: () => set({ user: null, isLoading: false, unreachable: true }),
  clearAuth: () => set({ user: null, isLoading: false, unreachable: false }),
}));
