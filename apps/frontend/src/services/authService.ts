import type { ApiHealthResponse, ApiSuccessResponse } from '../types/api';
import type {
  AuthSessionData,
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from '../types/auth';
import { apiClient, requestSingleFlightRefresh } from './apiClient';
import { clearAccessToken, setAccessToken } from './tokenStore';

export const authService = {
  async register(payload: RegisterPayload): Promise<AuthSessionData> {
    const response = await apiClient.post<ApiSuccessResponse<AuthSessionData>>(
      '/auth/register',
      payload,
      { _skipAuthRefresh: true },
    );
    const sessionData = response.data.data;
    setAccessToken(sessionData.accessToken);
    return sessionData;
  },

  async login(payload: LoginPayload): Promise<AuthSessionData> {
    const response = await apiClient.post<ApiSuccessResponse<AuthSessionData>>(
      '/auth/login',
      payload,
      { _skipAuthRefresh: true },
    );
    const sessionData = response.data.data;
    setAccessToken(sessionData.accessToken);
    return sessionData;
  },

  async refreshSession(): Promise<AuthSessionData | null> {
    return requestSingleFlightRefresh();
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response =
      await apiClient.get<ApiSuccessResponse<{ user: AuthUser }>>('/auth/me');
    return response.data.data.user;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post<ApiSuccessResponse<null>>(
        '/auth/logout',
        {},
        { _skipAuthRefresh: true },
      );
    } finally {
      clearAccessToken();
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await apiClient.post<ApiSuccessResponse<null>>('/auth/logout-all', {});
    } finally {
      clearAccessToken();
    }
  },

  async getSystemHealth(): Promise<ApiHealthResponse> {
    const response = await apiClient.get<ApiHealthResponse>('/health', {
      _skipAuthRefresh: true,
    });
    return response.data;
  },
};
