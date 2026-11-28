import { StatCard } from '../components/shared/StatCard';
import { AccountStatusBadge } from '../components/shared/StatusBadge';
import { Badge } from '../components/ui/Badge';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SessionActionsCard } from '../features/auth/SessionActionsCard';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function AdminDashboardPage() {
  useDocumentTitle('Administrator Dashboard');
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Administrator Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Signed in as {user.fullName}. Platform administration foundation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="indigo">Admin Workspace</Badge>
          <LinkButton to="/admin/settings" variant="outline" size="sm">
            Account &amp; Security
          </LinkButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Access Role"
          value="ADMIN"
          badge={<Badge variant="indigo">Administrator</Badge>}
          helperText="Platform governance privileges"
        />
        <StatCard
          label="Account Status"
          value={user.accountStatus.toUpperCase()}
          badge={<AccountStatusBadge status={user.accountStatus} />}
          helperText="Verified active operator"
        />
        <StatCard
          label="Last Sign-In"
          value={
            user.lastLoginAt
              ? new Date(user.lastLoginAt).toLocaleDateString()
              : 'Initial session'
          }
          helperText="Single-flight rotating refresh"
        />
      </div>

      <SessionActionsCard compact />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Recruiter Approval Queue
            </h3>
            <Badge variant="neutral">Phase 2</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Review pending recruiter registrations and approve or reject
            organization publishing permissions.
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Account Moderation
            </h3>
            <Badge variant="neutral">Phase 2</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Manage account statuses (active, suspended, disabled) with automatic
            session revocation and opportunity unpublishing.
          </p>
        </Card>
      </div>
    </div>
  );
}
