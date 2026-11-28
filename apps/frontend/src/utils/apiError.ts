import axios from 'axios';
import type { ApiErrorResponse } from '../types/api';

export interface NormalizedApiError {
  message: string;
  code: string;
  status: number;
  fieldErrors: Record<string, string[] | undefined>;
}

export function extractApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const status = error.response?.status ?? 0;
    const payload = error.response?.data;

    if (payload && typeof payload === 'object') {
      return {
        message:
          payload.message ||
          error.message ||
          'An unexpected error occurred while processing your request.',
        code: payload.code || 'API_ERROR',
        status,
        fieldErrors: payload.errors ?? {},
      };
    }

    if (error.code === 'ECONNABORTED') {
      return {
        message: 'The request timed out. Please try again.',
        code: 'REQUEST_TIMEOUT',
        status: 0,
        fieldErrors: {},
      };
    }

    if (!error.response) {
      return {
        message:
          'Unable to reach the backend server. Please verify that the API service is running.',
        code: 'NETWORK_ERROR',
        status: 0,
        fieldErrors: {},
      };
    }

    return {
      message: error.message || 'Request failed.',
      code: 'HTTP_ERROR',
      status,
      fieldErrors: {},
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      code: 'CLIENT_ERROR',
      status: 0,
      fieldErrors: {},
    };
  }

  return {
    message: 'An unknown error occurred.',
    code: 'UNKNOWN_ERROR',
    status: 0,
    fieldErrors: {},
  };
}
