import { createContext } from 'react';
import type { AuthUser, LoginPayload, RegisterPayload } from '../types/auth';

export interface AuthNotice {
  variant: 'info' | 'warning' | 'error';
  message: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  authNotice: AuthNotice | null;
  clearAuthNotice: () => void;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshCurrentUser: () => Promise<AuthUser | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
