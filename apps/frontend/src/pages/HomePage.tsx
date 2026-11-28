import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorState } from '../components/shared/ErrorState';
import { Badge } from '../components/ui/Badge';
import { Button, LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  BriefcaseIcon,
  ShieldCheckIcon,
} from '../components/ui/Icons';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { authService } from '../services/authService';
import type { ApiHealthResponse } from '../types/api';
import { extractApiError } from '../utils/apiError';
import { getRoleDashboardPath } from '../utils/rolePaths';

export function HomePage() {
  useDocumentTitle();
  const { user, isAuthenticated, isInitializing } = useAuth();
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await authService.getSystemHealth();
      setHealth(data);
    } catch (error) {
      setHealthError(extractApiError(error).message);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const dashboardPath = user ? getRoleDashboardPath(user.role) : '/dashboard';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16 space-y-12">
      {/* Hero section */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7 space-y-5">
          <Badge variant="indigo">Internship &amp; Job Portal</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.15]">
            Connect talented candidates with verified recruiters.
          </h1>
          <p className="text-base leading-7 text-slate-600 max-w-2xl">
            JOB SEEKER brings students, graduates, and experienced professionals
            together with verified hiring teams across internship and full-time
            opportunities.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isInitializing ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Spinner size="sm" />
                <span>Checking active session...</span>
              </div>
            ) : isAuthenticated && user ? (
              <>
                <LinkButton to={dashboardPath} variant="primary" size="lg">
                  Open My Workspace
                </LinkButton>
                <LinkButton to="/about" variant="outline" size="lg">
                  How It Works
                </LinkButton>
              </>
            ) : (
              <>
                <LinkButton
                  to="/register?role=job_seeker"
                  variant="primary"
                  size="lg"
                >
                  Register as Candidate
                </LinkButton>
                <LinkButton
                  to="/register?role=recruiter"
                  variant="outline"
                  size="lg"
                >
                  Register as Recruiter
                </LinkButton>
                <LinkButton to="/login" variant="ghost" size="lg">
                  Sign in
                </LinkButton>
              </>
            )}
          </div>
        </div>

        {/* Product Onboarding Summary Card */}
        <div className="lg:col-span-5">
          <Card padding="md" className="space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <BriefcaseIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Role-Based Workspaces
                </h2>
                <p className="text-xs text-slate-600">
                  Dedicated workflows for candidates, hiring teams, and admins.
                </p>
              </div>
            </div>

            <ul className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <Badge variant="indigo" className="mt-0.5 shrink-0">
                  Candidates
                </Badge>
                <span>
                  Maintain skills, resumes, and verified application histories.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge variant="warning" className="mt-0.5 shrink-0">
                  Recruiters
                </Badge>
                <span>
                  Organization verification before publishing openings keeps
                  listings trustworthy.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Badge variant="neutral" className="mt-0.5 shrink-0">
                  AI Ready
                </Badge>
                <span>
                  Built with an independent FastAPI bridge for future skill
                  extraction and matching.
                </span>
              </li>
            </ul>

            <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
              <Link
                to="/about"
                className="font-semibold text-indigo-600 hover:text-indigo-500"
              >
                Explore platform architecture &rarr;
              </Link>
              <ShieldCheckIcon className="h-4 w-4 text-emerald-600" />
            </div>
          </Card>
        </div>
      </section>

      {/* Platform Workflow Pillars */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-xl font-semibold text-slate-900">
            Platform Capabilities
          </h2>
          <Link
            to="/about"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            Learn more about verification &amp; roles
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card className="space-y-2">
            <Badge variant="indigo">For Candidates</Badge>
            <h3 className="text-base font-semibold text-slate-900 pt-1">
              Profiles, Internships &amp; Jobs
            </h3>
            <p className="text-sm leading-6 text-slate-600">
              Create your candidate workspace to prepare skills, resumes,
              discovery filters, and stage-by-stage application tracking.
            </p>
          </Card>

          <Card className="space-y-2">
            <Badge variant="warning">For Recruiters</Badge>
            <h3 className="text-base font-semibold text-slate-900 pt-1">
              Verified Organization Hiring
            </h3>
            <p className="text-sm leading-6 text-slate-600">
              Every recruiter organization is reviewed by platform administrators
              before posting opportunities to protect applicants.
            </p>
          </Card>

          <Card className="space-y-2">
            <Badge variant="neutral">Security First</Badge>
            <h3 className="text-base font-semibold text-slate-900 pt-1">
              Session &amp; Role Protection
            </h3>
            <p className="text-sm leading-6 text-slate-600">
              Short-lived in-memory access tokens paired with rotating HttpOnly
              refresh cookies and server-enforced role authorization.
            </p>
          </Card>
        </div>
      </section>

      {/* Subtle Live Service Connectivity Strip */}
      <section aria-label="Service status" className="border-t border-slate-200 pt-6">
        {healthError ? (
          <ErrorState
            title="Backend API Unavailable"
            message={healthError}
            onRetry={() => void loadHealth()}
            retryLabel="Retry connection"
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-700">
                Service Connectivity:
              </span>
              {healthLoading && !health ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Spinner size="sm" decorative />
                  <span>Checking API &amp; database...</span>
                </span>
              ) : health ? (
                <>
                  <Badge variant="success">API {health.status.toUpperCase()}</Badge>
                  <Badge
                    variant={
                      health.database.status === 'connected'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    Database: {health.database.status}
                  </Badge>
                </>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="sm"
              isLoading={healthLoading}
              onClick={() => void loadHealth()}
            >
              Refresh status
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
