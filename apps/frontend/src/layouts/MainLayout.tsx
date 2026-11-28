import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/shared/BrandMark';
import { RoleBadge } from '../components/shared/StatusBadge';
import { Alert } from '../components/ui/Alert';
import { Button, LinkButton } from '../components/ui/Button';
import { CloseIcon, MenuIcon } from '../components/ui/Icons';
import { useAuth } from '../hooks/useAuth';
import { getRoleDashboardPath } from '../utils/rolePaths';

export function MainLayout() {
  const {
    user,
    isAuthenticated,
    isInitializing,
    authNotice,
    clearAuthNotice,
    logout,
  } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!mobileMenuOpen) {
      return undefined;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      setMobileMenuOpen(false);
      navigate('/login');
    } finally {
      setIsLoggingOut(false);
    }
  }

  const dashboardPath = user ? getRoleDashboardPath(user.role) : '/dashboard';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <BrandMark />

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-1"
            >
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                Home
              </NavLink>

              <NavLink
                to="/about"
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                About
              </NavLink>

              {isAuthenticated && (
                <NavLink
                  to={dashboardPath}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  Dashboard
                </NavLink>
              )}
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-3">
            {isInitializing ? (
              <span className="text-xs text-slate-500">Checking session...</span>
            ) : isAuthenticated && user ? (
              <>
                <div className="flex items-center gap-2 border-r border-slate-200 pr-3">
                  <span className="text-sm font-medium text-slate-700">
                    {user.fullName}
                  </span>
                  <RoleBadge role={user.role} />
                </div>
                <LinkButton to={dashboardPath} variant="outline" size="sm">
                  Workspace
                </LinkButton>
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={isLoggingOut}
                  onClick={() => void handleLogout()}
                >
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <LinkButton to="/login" variant="ghost" size="sm">
                  Sign in
                </LinkButton>
                <LinkButton to="/register" variant="primary" size="sm">
                  Create account
                </LinkButton>
              </>
            )}
          </div>

          <button
            ref={menuButtonRef}
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-nav"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 md:hidden"
          >
            {mobileMenuOpen ? (
              <CloseIcon className="h-6 w-6" />
            ) : (
              <MenuIcon className="h-6 w-6" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div
            id="public-mobile-nav"
            className="border-t border-slate-200 bg-white px-4 py-4 space-y-3 md:hidden"
          >
            <nav aria-label="Mobile navigation" className="space-y-1">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                Home
              </NavLink>

              <NavLink
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                About
              </NavLink>

              {isAuthenticated && (
                <NavLink
                  to={dashboardPath}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm font-medium ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  Dashboard
                </NavLink>
              )}
            </nav>

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              {isAuthenticated && user ? (
                <>
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="text-sm font-medium text-slate-800">
                      {user.fullName}
                    </span>
                    <RoleBadge role={user.role} />
                  </div>
                  <LinkButton
                    to={dashboardPath}
                    variant="primary"
                    fullWidth
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Workspace
                  </LinkButton>
                  <Button
                    variant="outline"
                    fullWidth
                    isLoading={isLoggingOut}
                    onClick={() => void handleLogout()}
                  >
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <LinkButton
                    to="/login"
                    variant="outline"
                    fullWidth
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign in
                  </LinkButton>
                  <LinkButton
                    to="/register"
                    variant="primary"
                    fullWidth
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Create account
                  </LinkButton>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {authNotice && !isAuthenticated && (
          <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
            <Alert variant={authNotice.variant}>
              <div className="flex items-center justify-between gap-3">
                <span>{authNotice.message}</span>
                <button
                  type="button"
                  onClick={clearAuthNotice}
                  className="text-xs font-semibold underline hover:opacity-80 shrink-0"
                >
                  Dismiss
                </button>
              </div>
            </Alert>
          </div>
        )}
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600">
          <p className="font-medium text-slate-700">
            JOB SEEKER — Internship &amp; Job Portal
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <NavLink to="/about" className="hover:text-slate-900 hover:underline">
              About
            </NavLink>
            {isAuthenticated ? (
              <NavLink
                to={dashboardPath}
                className="hover:text-slate-900 hover:underline"
              >
                Workspace
              </NavLink>
            ) : (
              <>
                <NavLink to="/login" className="hover:text-slate-900 hover:underline">
                  Sign in
                </NavLink>
                <NavLink
                  to="/register"
                  className="hover:text-slate-900 hover:underline"
                >
                  Register
                </NavLink>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
