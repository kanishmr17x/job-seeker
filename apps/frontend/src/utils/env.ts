const DEFAULT_API_BASE_URL = 'http://localhost:5000/api/v1';

export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL,
  mode: import.meta.env.MODE,
} as const;
