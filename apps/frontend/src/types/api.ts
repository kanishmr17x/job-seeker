export interface ApiHealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  database: {
    configured: boolean;
    status: string;
  };
  timestamp: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  status?: string;
  message: string;
  code: string;
  errors?: Record<string, string[] | undefined>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}
