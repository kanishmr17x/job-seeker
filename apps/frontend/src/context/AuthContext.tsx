import axios from 'axios';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  registerUnauthorizedHandler,
  type UnauthorizedReason,
} from '../services/apiClient';
import { authService } from '../services/authService';
import { clearAccessToken, getAccessToken } from '../services/tokenStore';
import type { AuthUser, LoginPayload, RegisterPayload } from '../types/auth';
import { AuthContext, type AuthNotice } from './authContextValue';

interface AuthProviderProps {
  children: ReactNode;
}

const UNAUTHORIZED_NOTICES: Record<UnauthorizedReason, AuthNotice> = {
  session_expired: {
    variant: 'warning',
    message: 'Your session has expired. Please sign in again.',
  },
  account_suspended: {
    variant: 'error',
    message: 'Your account has been suspended. Please contact support.',
  },
  account_disabled: {
    variant: 'error',
    message: 'Your account has been disabled.',
  },
};

function extractResponseStatus(error: unknown): number | undefined {
  if (axios.isAxiosError(error)) {
    return error.response?.status;
  }
  if (error && typeof error === 'object' && 'response' in error) {
    const response = (error as { response?: { status?: number } }).response;
    return response?.status;
  }
  return undefined;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(null);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler((reason) => {
      clearAccessToken();
      setUser(null);
      setAuthNotice(UNAUTHORIZED_NOTICES[reason]);
    });

    return () => {
      registerUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function hydrateSession() {
      try {
        if (getAccessToken()) {
          const verifiedUser = await authService.getCurrentUser();
          if (!isCancelled) {
            setUser(verifiedUser);
            setAuthNotice(null);
          }
          return;
        }

        const refreshed = await authService.refreshSession();
        if (!isCancelled) {
          setUser(refreshed ? refreshed.user : null);
        }
      } catch (error: unknown) {
        if (!isCancelled) {
          clearAccessToken();
          setUser(null);
          const status = extractResponseStatus(error);
          if (status !== 401 && status !== 403) {
            setAuthNotice({
              variant: 'warning',
              message:
                'Unable to verify your session because the server or database is currently unavailable.',
            });
          }
        }
      } finally {
        if (!isCancelled) {
          setIsInitializing(false);
        }
      }
    }

    void hydrateSession();

    return () => {
      isCancelled = true;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const session = await authService.login(payload);
    setAuthNotice(null);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      const session = await authService.register(payload);
      setAuthNotice(null);
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authService.logout();
    } catch {
      // Client token is already cleared in authService.logout(); proceed with local sign-out.
    } finally {
      setUser(null);
      setAuthNotice(null);
    }
  }, []);

  const logoutAll = useCallback(async (): Promise<void> => {
    try {
      await authService.logoutAll();
    } finally {
      setUser(null);
      setAuthNotice(null);
    }
  }, []);

  const refreshCurrentUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const freshUser = await authService.getCurrentUser();
      setUser(freshUser);
      return freshUser;
    } catch {
      clearAccessToken();
      setUser(null);
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isInitializing,
        authNotice,
        clearAuthNotice,
        login,
        register,
        logout,
        logoutAll,
        refreshCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
