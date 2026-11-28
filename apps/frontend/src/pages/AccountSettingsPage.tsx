import { RoleBadge } from '../components/shared/StatusBadge';
import { Card } from '../components/ui/Card';
import { SessionActionsCard } from '../features/auth/SessionActionsCard';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function AccountSettingsPage() {
  useDocumentTitle('Account & Security');
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Account &amp; Security
          </h1>
          <p className="text-sm text-slate-600">
            Review your account metadata and manage active sessions.
          </p>
        </div>
        <RoleBadge role={user.role} />
      </div>

      <SessionActionsCard />

      <Card className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          Security Guarantees
        </h2>
        <p className="text-sm leading-6 text-slate-600">
          Short-lived access credentials remain in memory during active sessions,
          and signing out across all devices immediately invalidates existing
          refresh sessions across browsers.
        </p>
      </Card>
    </div>
  );
}
