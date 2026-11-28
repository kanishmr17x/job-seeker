import { Badge } from '../components/ui/Badge';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getRoleDashboardPath } from '../utils/rolePaths';

export function AboutPage() {
  useDocumentTitle('About');
  const { user, isAuthenticated } = useAuth();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 space-y-8">
      <div className="space-y-3">
        <Badge variant="indigo">Platform Overview</Badge>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Built for trustworthy internship and job hiring.
        </h1>
        <p className="text-base leading-7 text-slate-600">
          JOB SEEKER separates candidate discovery, verified organization hiring,
          and administrative governance into distinct role-protected workspaces.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Recruiter Verification Gate
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            New recruiter registrations start in <strong className="font-semibold">pending</strong>{' '}
            status so administrators can verify organization legitimacy before
            any job or internship goes live.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Security &amp; Session Architecture
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            Access tokens stay strictly in memory instead of browser storage,
            backed by HttpOnly rotating refresh cookies and CSRF origin checks.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Unified Jobs &amp; Internships
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            Full-time roles and student internships follow structured schema
            rules covering compensation, duration, stipends, PPO potential, and
            skills.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Modular AI Service Integration
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            Resume skill extraction and candidate-job match scoring run behind an
            independent Python FastAPI microservice without slowing down core
            portal workflows.
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        {isAuthenticated && user ? (
          <LinkButton to={getRoleDashboardPath(user.role)} variant="primary">
            Go to My Workspace
          </LinkButton>
        ) : (
          <>
            <LinkButton to="/register" variant="primary">
              Create an Account
            </LinkButton>
            <LinkButton to="/login" variant="outline">
              Sign in
            </LinkButton>
          </>
        )}
        <LinkButton to="/" variant="ghost">
          Back to Home
        </LinkButton>
      </div>
    </div>
  );
}
