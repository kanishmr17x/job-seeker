import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosAdapter } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Button } from '../components/ui/Button';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { SessionActionsCard } from '../features/auth/SessionActionsCard';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { AboutPage } from '../pages/AboutPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ApprovedRecruiterRoute } from '../routes/ApprovedRecruiterRoute';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { RoleRoute } from '../routes/RoleRoute';
import { apiClient, registerUnauthorizedHandler } from '../services/apiClient';
import { clearAccessToken, getAccessToken, setAccessToken } from '../services/tokenStore';
import type { AuthUser } from '../types/auth';

const pendingRecruiter: AuthUser = {
  id: '6745a1b2c3d4e5f600000101',
  fullName: 'Pending Recruiter',
  email: 'pending.recruiter@example.com',
  role: 'recruiter',
  accountStatus: 'active',
  recruiterStatus: 'pending',
  recruiterProfile: {
    companyName: 'Beta Org',
  },
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

const approvedRecruiter: AuthUser = {
  ...pendingRecruiter,
  id: '6745a1b2c3d4e5f600000102',
  email: 'approved.recruiter@example.com',
  recruiterStatus: 'approved',
};

const adminUser: AuthUser = {
  id: '6745a1b2c3d4e5f600000103',
  fullName: 'Platform Admin',
  email: 'admin@example.com',
  role: 'admin',
  accountStatus: 'active',
  recruiterStatus: null,
  createdAt: '2026-11-26T00:00:00.000Z',
  updatedAt: '2026-11-26T00:00:00.000Z',
};

describe('Phase A Stabilization, Design System & Guards', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    clearAccessToken();
    registerUnauthorizedHandler(null);
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    clearAccessToken();
  });

  it('preserves FormData multipart uploads without JSON serialization while keeping JSON default', async () => {
    const capturedContentTypes: Array<string | undefined> = [];
    const capturedBodies: unknown[] = [];

    apiClient.defaults.adapter = async (config) => {
      const headers = config.headers as Record<string, unknown>;
      const ct =
        typeof config.headers?.get === 'function'
          ? (config.headers.get('Content-Type') as string | undefined)
          : (headers['Content-Type'] as string | undefined);
      capturedContentTypes.push(ct);
      capturedBodies.push(config.data);
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { success: true, message: 'OK', data: null },
      };
    };

    const formData = new FormData();
    formData.append('resume', new Blob(['pdf'], { type: 'application/pdf' }), 'cv.pdf');

    await apiClient.post('/test-upload', formData);
    await apiClient.post('/test-json', { hello: 'world' });

    expect(capturedContentTypes[0]).toBe('multipart/form-data');
    expect(capturedBodies[0]).toBeInstanceOf(FormData);
    expect(capturedContentTypes[1]).toBe('application/json');
  });

  it('gates ApprovedRecruiterRoute for pending/rejected recruiters and allows approved recruiters', async () => {
    let activeUser = pendingRecruiter;

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/refresh') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            message: 'OK',
            data: { user: activeUser, accessToken: 'recruiter_jwt' },
          },
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    }) as AxiosAdapter;

    const firstRender = render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/recruiter/opportunities/new']}>
            <Routes>
              <Route element={<ProtectedRoute />}>
                <Route element={<RoleRoute allowedRoles={['recruiter']} />}>
                  <Route element={<ApprovedRecruiterRoute />}>
                    <Route
                      path="/recruiter/opportunities/new"
                      element={<div>Create Opening Form</div>}
                    />
                  </Route>
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Recruiter Verification Pending')).toBeInTheDocument();
    });
    expect(screen.queryByText('Create Opening Form')).not.toBeInTheDocument();

    firstRender.unmount();
    clearAccessToken();
    activeUser = approvedRecruiter;

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/recruiter/opportunities/new']}>
            <Routes>
              <Route element={<ProtectedRoute />}>
                <Route element={<RoleRoute allowedRoles={['recruiter']} />}>
                  <Route element={<ApprovedRecruiterRoute />}>
                    <Route
                      path="/recruiter/opportunities/new"
                      element={<div>Create Opening Form</div>}
                    />
                  </Route>
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Create Opening Form')).toBeInTheDocument();
    });
  });

  it('requires ConfirmDialog confirmation before sign-out-all and handles suspended session redirect reason', async () => {
    let logoutAllCalls = 0;
    setAccessToken('admin_jwt');

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: { user: adminUser } },
        };
      }
      if (config.url === '/auth/logout-all') {
        logoutAllCalls += 1;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'Revoked', data: null },
        };
      }
      if (config.url === '/protected-check') {
        throw {
          isAxiosError: true,
          response: {
            status: 403,
            data: {
              success: false,
              message: 'Account suspended',
              code: 'ACCOUNT_SUSPENDED',
            },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    }) as AxiosAdapter;

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/admin']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/admin" element={<AdminDashboardPage />} />
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Administrator Dashboard')).toBeInTheDocument();
    });

    // Open confirmation dialog and cancel via Escape first
    fireEvent.click(screen.getByRole('button', { name: /Sign out all devices/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(logoutAllCalls).toBe(0);

    // Re-open and confirm sign out all
    fireEvent.click(screen.getByRole('button', { name: /Sign out all devices/i }));
    const confirmButtons = await screen.findAllByRole('button', {
      name: /Sign out all devices/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Sign in to JOB SEEKER')).toBeInTheDocument();
    });
    expect(logoutAllCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
  });

  it('shows suspension explanation on LoginPage after 403 ACCOUNT_SUSPENDED response', async () => {
    setAccessToken('active_jwt');

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: { user: adminUser } },
        };
      }
      if (config.url === '/protected-ping') {
        throw {
          isAxiosError: true,
          response: {
            status: 403,
            data: {
              success: false,
              message: 'Suspended',
              code: 'ACCOUNT_SUSPENDED',
            },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    }) as AxiosAdapter;

    function PingCaller() {
      return (
        <button
          type="button"
          onClick={() => void apiClient.get('/protected-ping').catch(() => {})}
        >
          Trigger Suspended
        </button>
      );
    }

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/probe']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/probe" element={<PingCaller />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    const btn = await screen.findByRole('button', { name: 'Trigger Suspended' });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(
        screen.getByText('Your account has been suspended. Please contact support.'),
      ).toBeInTheDocument();
    });
  });

  it('renders NotFoundPage and AboutPage, accessible role toggles, and non-nested loading buttons', async () => {
    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/refresh') {
        throw {
          isAxiosError: true,
          response: {
            status: 401,
            data: { success: false, message: 'Missing', code: 'REFRESH_TOKEN_MISSING' },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    }) as AxiosAdapter;

    const { unmount } = render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/unknown-route-check']}>
            <Routes>
              <Route path="/about" element={<AboutPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Page not found')).toBeInTheDocument();
    });
    unmount();

    clearAccessToken();
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/register']}>
            <Routes>
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/loading-btn" element={<Button isLoading>Save</Button>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Create your account')).toBeInTheDocument();
    });

    const seekerBtn = screen.getByRole('button', { name: /Job Seeker/i });
    const recruiterBtn = screen.getByRole('button', { name: /Recruiter/i });
    expect(seekerBtn).toHaveAttribute('aria-pressed', 'true');
    expect(recruiterBtn).toHaveAttribute('aria-pressed', 'false');

    const togglePwdBtn = screen.getByRole('button', { name: 'Show password' });
    expect(togglePwdBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(togglePwdBtn);
    expect(
      screen.getByRole('button', { name: 'Hide password' }),
    ).toHaveAttribute('aria-pressed', 'true');

    // Loading Button sets aria-busy without nested status role
    const { container } = render(<Button isLoading>Submitting</Button>);
    const btn = container.querySelector('button');
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('recovers gracefully when SessionActionsCard logout request fails with 503', async () => {
    setAccessToken('admin_jwt');

    apiClient.defaults.adapter = (async (config) => {
      if (config.url === '/auth/me') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, message: 'OK', data: { user: adminUser } },
        };
      }
      if (config.url === '/auth/logout') {
        throw {
          isAxiosError: true,
          response: {
            status: 503,
            data: { success: false, message: 'DB down', code: 'DATABASE_UNAVAILABLE' },
          },
          config,
        };
      }
      throw new Error(`Unexpected URL: ${config.url}`);
    }) as AxiosAdapter;

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <Routes>
              <Route path="/login" element={<div>Login Landing</div>} />
              <Route element={<ProtectedRoute />}>
                <Route path="/settings" element={<SessionActionsCard />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );

    const signOutBtn = await screen.findByRole('button', { name: /^Sign out$/i });
    fireEvent.click(signOutBtn);

    await waitFor(() => {
      expect(screen.getByText('Login Landing')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBeNull();
  });
});
