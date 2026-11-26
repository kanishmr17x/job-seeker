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
