import { StatCard } from '../components/shared/StatCard';
import {
  AccountStatusBadge,
  RecruiterStatusBadge,
} from '../components/shared/StatusBadge';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SessionActionsCard } from '../features/auth/SessionActionsCard';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function RecruiterDashboardPage() {
  useDocumentTitle('Recruiter Dashboard');
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  const recruiterStatus = user.recruiterStatus ?? 'pending';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Recruiter Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Welcome, {user.fullName}. Manage your organization&apos;s hiring
            workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <RecruiterStatusBadge
            status={recruiterStatus}
            prefix="Approval Status: "
          />
          <LinkButton to="/recruiter/settings" variant="outline" size="sm">
            Account &amp; Security
          </LinkButton>
        </div>
      </div>

      {recruiterStatus === 'pending' && (
        <Alert variant="warning" title="Verification Pending">
          Your recruiter account is currently pending administrator approval.
          You can access your workspace, but opportunity creation and publishing
          remain locked until an administrator verifies your account.
        </Alert>
      )}

      {recruiterStatus === 'rejected' && (
        <Alert variant="error" title="Verification Rejected">
          {user.recruiterApproval?.rejectionReason
            ? `Reason: ${user.recruiterApproval.rejectionReason}`
            : 'Your recruiter verification request was rejected. Opportunity publishing is disabled.'}
        </Alert>
      )}

      {recruiterStatus === 'approved' && (
        <Alert variant="success" title="Verified Recruiter">
          Your organization is approved for opportunity publishing.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Verification State"
          value={recruiterStatus.toUpperCase()}
          badge={<RecruiterStatusBadge status={recruiterStatus} />}
          helperText="Admin approval governs posting access"
        />
        <StatCard
          label="Account Status"
          value={user.accountStatus.toUpperCase()}
          badge={<AccountStatusBadge status={user.accountStatus} />}
          helperText="Session access active"
        />
        <StatCard
          label="Last Sign-In"
          value={
            user.lastLoginAt
              ? new Date(user.lastLoginAt).toLocaleDateString()
              : 'Initial session'
          }
          helperText="Protected by rotating refresh sessions"
        />
      </div>

      {user.recruiterProfile && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Organization Summary
          </h2>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500">Company</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {user.recruiterProfile.companyName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Designation
              </dt>
              <dd className="mt-0.5 text-slate-800">
                {user.recruiterProfile.designation || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Website</dt>
              <dd className="mt-0.5 text-slate-800 break-all">
                {user.recruiterProfile.companyWebsite || 'Not specified'}
              </dd>
            </div>
          </dl>
        </Card>
      )}

      <SessionActionsCard compact />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Opportunity Management
            </h3>
            <Badge variant="neutral">Phase 3</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Create, edit, publish, and close job and internship postings once
            opportunity APIs are integrated and your recruiter status is
            approved.
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Applicant Review Pipeline
            </h3>
            <Badge variant="neutral">Phase 4</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Review incoming candidate applications, update stage transitions,
            and manage hiring notes.
          </p>
        </Card>
      </div>
    </div>
  );
}
