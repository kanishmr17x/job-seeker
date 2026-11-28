import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/shared/BrandMark';
import { RecruiterStatusBadge, RoleBadge } from '../components/shared/StatusBadge';
import { Button } from '../components/ui/Button';
import { CloseIcon, MenuIcon } from '../components/ui/Icons';
import { useAuth } from '../hooks/useAuth';
import {
  getRoleDashboardPath,
  getRoleSettingsPath,
} from '../utils/rolePaths';

interface NavItem {
  label: string;
  to: string;
  end?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!sidebarOpen) {
      return undefined;
    }

    const triggerElement = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFirst = () => {
      const el = drawerRef.current;
      if (!el) {
        return;
      }
      const focusable = el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    };

    focusFirst();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }

      if (event.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusable.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      triggerElement?.focus();
    };
  }, [sidebarOpen]);

  if (!user) {
    return null;
  }

  const dashboardPath = getRoleDashboardPath(user.role);
  const settingsPath = getRoleSettingsPath(user.role);

  const navItems: NavItem[] = [
    { label: 'Overview', to: dashboardPath, end: true },
    { label: 'Account & Security', to: settingsPath, end: true },
    { label: 'Portal Home', to: '/', end: true },
  ];

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      setSidebarOpen(false);
      navigate('/login');
    } finally {
      setIsLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Signed in as
          </p>
          <p className="truncate text-sm font-semibold text-slate-900">
            {user.fullName}
          </p>
          <p className="truncate text-xs text-slate-600">{user.email}</p>
          <div className="pt-1 flex flex-wrap gap-1.5">
            <RoleBadge role={user.role} />
            {user.role === 'recruiter' && user.recruiterStatus && (
              <RecruiterStatusBadge status={user.recruiterStatus} />
            )}
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <Button
          variant="outline"
          size="sm"
          fullWidth
          isLoading={isLoggingOut}
          onClick={() => void handleLogout()}
        >
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              ref={triggerRef}
              type="button"
              aria-label="Open workspace sidebar"
              aria-expanded={sidebarOpen}
              aria-controls="workspace-mobile-drawer"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </button>

            <BrandMark compact />
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-sm font-medium text-slate-700">
              {user.fullName}
            </span>
            <RoleBadge role={user.role} />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop sticky persistent sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white">
          <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
            {sidebarContent}
          </div>
        </aside>

        {/* Mobile / tablet accessible slide-over dialog */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              aria-hidden="true"
              onClick={() => setSidebarOpen(false)}
            />
            <aside
              id="workspace-mobile-drawer"
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Workspace navigation menu"
              className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl"
            >
              <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
                <span className="text-sm font-bold text-slate-900">
                  Workspace Menu
                </span>
                <button
                  type="button"
                  aria-label="Close workspace sidebar"
                  onClick={() => setSidebarOpen(false)}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
            </aside>
          </div>
        )}

        <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
