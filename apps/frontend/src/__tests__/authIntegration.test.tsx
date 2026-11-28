import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../hooks/useAuth';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { MainLayout } from '../layouts/MainLayout';
import { CandidateDashboardPage } from '../pages/CandidateDashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { RecruiterDashboardPage } from '../pages/RecruiterDashboardPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { PublicOnlyRoute } from '../routes/PublicOnlyRoute';
import { RoleRoute } from '../routes/RoleRoute';
import { apiClient, registerUnauthorizedHandler } from '../services/apiClient';
import { clearAccessToken, getAccessToken, setAccessToken } from '../services/tokenStore';
import type { AuthUser } from '../types/auth';

const mockCandidate: AuthUser = {
  id: '6745a1b2c3d4e5f600000001',
  fullName: 'Jane Seeker',
  email: 'jane@example.com',
  role: 'job_seeker',
  accountStatus: 'active',
  recruiterStatus: null,
  lastLoginAt: null,
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

const mockPendingRecruiter: AuthUser = {
  id: '6745a1b2c3d4e5f600000002',
  fullName: 'Alex Recruiter',
  email: 'alex@acme.example',
  role: 'recruiter',
  accountStatus: 'active',
  recruiterStatus: 'pending',
  recruiterProfile: {
    companyName: 'Acme Labs',
    companyWebsite: 'https://acme.example',
    designation: 'Talent Lead',
  },
  lastLoginAt: null,
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

function renderWithRouter(initialEntries: string[], useStrictMode = false) {
  const tree = (
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<div>Home Public</div>} />
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route element={<RoleRoute allowedRoles={['job_seeker']} />}>
                <Route path="/dashboard" element={<CandidateDashboardPage />} />
              </Route>
              <Route element={<RoleRoute allowedRoles={['recruiter']} />}>
                <Route path="/recruiter" element={<RecruiterDashboardPage />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );

  return render(useStrictMode ? <StrictMode>{tree}</StrictMode> : tree);
}

describe('Frontend Auth Integration & Routing', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    clearAccessToken();
    window.localStorage.clear();
    window.sessionStorage.clear();
    registerUnauthorizedHandler(null);
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    clearAccessToken();
  });

  it('configures withCredentials=true and X-Requested-With header on apiClient', () => {
    expect(apiClient.defaults.withCredentials).toBe(true);
    expect(apiClient.defaults.headers['X-Requested-With']).toBe('XMLHttpRequest');
  });

  it('performs single-flight refresh on concurrent 401 responses without exposing tokens in storage', async () => {
    let refreshCount = 0;
    setAccessToken('expired_jwt_token');

    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/refresh') {
        refreshCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Refreshed',
            data: { user: mockCandidate, accessToken: 'fresh_jwt_token' },
          },
        };
      }

      if (config.headers.Authorization === 'Bearer expired_jwt_token') {
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'Expired',
              code: 'TOKEN_EXPIRED',
            },
          },
          config,
        };
      }

      if (config.headers.Authorization === 'Bearer fresh_jwt_token') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'OK',
            data: { user: mockCandidate },
          },
        };
      }

      throw new Error(`Unexpected request: ${config.url}`);
    };

    apiClient.defaults.adapter = adapter;

    const [res1, res2] = await Promise.all([
      apiClient.get('/auth/me'),
      apiClient.get('/auth/me'),
    ]);

    expect(refreshCount).toBe(1);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(getAccessToken()).toBe('fresh_jwt_token');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('hydrates once under React StrictMode and redirects unauthenticated users from /dashboard to /login', async () => {
    let refreshCalls = 0;

    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'Missing cookie',
              code: 'REFRESH_TOKEN_MISSING',
            },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    };

    renderWithRouter(['/dashboard'], true);

    await waitFor(() => {
      expect(screen.getByText('Sign in to JOB SEEKER')).toBeInTheDocument();
    });

    expect(refreshCalls).toBe(1);
    expect(window.localStorage.length).toBe(0);
  });

  it('supports registration as recruiter (no admin option) and displays pending approval banner', async () => {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'No session',
              code: 'REFRESH_TOKEN_MISSING',
            },
          },
          config,
        };
      }
      if (config.url === '/auth/register') {
        const body =
          typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        expect(body.role).toBe('recruiter');
        expect(body.companyName).toBe('Acme Labs');
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Registration successful.',
            data: {
              user: mockPendingRecruiter,
              accessToken: 'recruiter_access_token',
            },
          },
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    };

    renderWithRouter(['/register']);

    await waitFor(() => {
      expect(screen.getByText('Create your account')).toBeInTheDocument();
    });

    // Admin role must never appear in registration choices
    expect(screen.queryByText(/^admin$/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Recruiter/i }));
    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Alex Recruiter' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'alex@acme.example' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText(/Company name/i), {
      target: { value: 'Acme Labs' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Create Recruiter Account/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Recruiter Dashboard')).toBeInTheDocument();
    });
    expect(screen.getByText('Verification Pending')).toBeInTheDocument();
    expect(screen.getByText('Acme Labs')).toBeInTheDocument();
    expect(getAccessToken()).toBe('recruiter_access_token');
  });

  it('handles invalid login errors and successful login + role protection + logout', async () => {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'No cookie',
              code: 'REFRESH_TOKEN_MISSING',
            },
          },
          config,
        };
      }
      if (config.url === '/auth/login') {
        const body =
          typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        if (body.password !== 'Password123') {
          throw {
            isAxiosError: true,
            response: {
              status: 401,
              data: {
                success: false,
                message: 'Invalid email address or password.',
                code: 'INVALID_CREDENTIALS',
              },
            },
            config,
          };
        }
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Login successful.',
            data: { user: mockCandidate, accessToken: 'candidate_jwt' },
          },
        };
      }
      if (config.url === '/auth/logout') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'Logged out', data: null },
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    };

    renderWithRouter(['/login']);

    await waitFor(() => {
      expect(screen.getByText('Sign in to JOB SEEKER')).toBeInTheDocument();
    });

    // Invalid password attempt
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'jane@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'WrongPass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Invalid email address or password.'),
      ).toBeInTheDocument();
    });

    // Valid password attempt
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(screen.getByText('Candidate Dashboard')).toBeInTheDocument();
    });

    // Sign out clears memory token and redirects back to /login
    const signOutButtons = screen.getAllByRole('button', { name: /^Sign out$/i });
    fireEvent.click(signOutButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Sign in to JOB SEEKER')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBeNull();
  });

  it('enforces RoleRoute 403 view when job_seeker accesses /recruiter', async () => {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'Refreshed',
            data: { user: mockCandidate, accessToken: 'candidate_jwt' },
          },
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    };

    renderWithRouter(['/recruiter']);

    await waitFor(() => {
      expect(screen.getByText('Access Restricted (403)')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Insufficient Role Permissions'),
    ).toBeInTheDocument();
  });

  it('clears user and redirects to /login when an expired session fails to refresh', async () => {
    function ProtectedProbe() {
      const { refreshCurrentUser } = useAuth();
      return (
        <button type="button" onClick={() => void refreshCurrentUser()}>
          Trigger Protected Call
        </button>
      );
    }

    let callCount = 0;
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        callCount += 1;
        if (callCount === 1) {
          return {
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
            data: {
              success: true,
              message: 'OK',
              data: { user: mockCandidate, accessToken: 'expiring_jwt' },
            },
          };
        }
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'Session compromised',
              code: 'SESSION_COMPROMISED',
            },
          },
          config,
        };
      }
      if (config.url === '/auth/me') {
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: {
              success: false,
              message: 'Expired',
              code: 'TOKEN_EXPIRED',
            },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    };

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/probe']}>
          <Routes>
            <Route path="/login" element={<div>Redirected To Login</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/probe" element={<ProtectedProbe />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const triggerBtn = await screen.findByRole('button', {
      name: 'Trigger Protected Call',
    });
    fireEvent.click(triggerBtn);

    await waitFor(() => {
      expect(screen.getByText('Redirected To Login')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBeNull();
  });
});
