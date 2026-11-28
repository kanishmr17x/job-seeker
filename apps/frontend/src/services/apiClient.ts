import axios, { type AxiosError } from 'axios';
import type { ApiErrorResponse, ApiSuccessResponse } from '../types/api';
import type { AuthSessionData } from '../types/auth';
import { env } from '../utils/env';
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from './tokenStore';

declare module 'axios' {
  export interface AxiosRequestConfig {
    _retry?: boolean;
    _skipAuthRefresh?: boolean;
  }
  export interface InternalAxiosRequestConfig {
    _retry?: boolean;
    _skipAuthRefresh?: boolean;
  }
}

export type UnauthorizedReason =
  | 'session_expired'
  | 'account_suspended'
  | 'account_disabled';

type UnauthorizedHandler = (reason: UnauthorizedReason) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let inFlightRefreshPromise: Promise<AuthSessionData | null> | null = null;

export function registerUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

const AUTH_NO_RETRY_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
];

function isNoRetryAuthRoute(url?: string): boolean {
  if (!url) {
    return false;
  }
  return AUTH_NO_RETRY_PATHS.some((path) => url.includes(path));
}

/**
 * Deduplicates concurrent refresh calls (including React 19 StrictMode double-mounts
 * and parallel 401 request retries) into a single POST /api/v1/auth/refresh call so
 * the backend's single-use refresh token rotation never sees a false-positive replay.
 */
export function requestSingleFlightRefresh(): Promise<AuthSessionData | null> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = apiClient
    .post<ApiSuccessResponse<AuthSessionData>>(
      '/auth/refresh',
      {},
      { _skipAuthRefresh: true },
    )
    .then((response) => {
      const sessionData = response.data.data;
      setAccessToken(sessionData.accessToken);
      return sessionData;
    })
    .catch((error: unknown) => {
      if (axios.isAxiosError<ApiErrorResponse>(error)) {
        const status = error.response?.status;
        if (status === 401 || status === 403) {
          clearAccessToken();
          return null;
        }
      }
      throw error;
    })
    .finally(() => {
      inFlightRefreshPromise = null;
    });

  return inFlightRefreshPromise;
}

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (config.data instanceof FormData && config.headers) {
    if (typeof config.headers.set === 'function') {
      config.headers.set('Content-Type', 'multipart/form-data');
    } else {
      config.headers['Content-Type'] = 'multipart/form-data';
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest._skipAuthRefresh &&
      !isNoRetryAuthRoute(originalRequest.url)
    ) {
      originalRequest._retry = true;

      try {
        const refreshed = await requestSingleFlightRefresh();
        if (refreshed) {
          originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
          return apiClient(originalRequest);
        }
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }

      clearAccessToken();
      unauthorizedHandler?.('session_expired');
    }

    if (status === 403) {
      const code = error.response?.data?.code;
      if (code === 'ACCOUNT_SUSPENDED') {
        clearAccessToken();
        unauthorizedHandler?.('account_suspended');
      } else if (code === 'ACCOUNT_DISABLED') {
        clearAccessToken();
        unauthorizedHandler?.('account_disabled');
      }
    }

    return Promise.reject(error);
  },
);
