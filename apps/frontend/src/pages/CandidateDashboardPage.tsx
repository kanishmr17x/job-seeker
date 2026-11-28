import { useEffect, useState } from 'react';
import { StatCard } from '../components/shared/StatCard';
import { AccountStatusBadge } from '../components/shared/StatusBadge';
import { Badge } from '../components/ui/Badge';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SessionActionsCard } from '../features/auth/SessionActionsCard';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { candidateProfileService } from '../services/candidateProfileService';
import type { ProfileCompletionSummary } from '../types/profile';

export function CandidateDashboardPage() {
  useDocumentTitle('Candidate Dashboard');
  const { user } = useAuth();
  const [completion, setCompletion] = useState<ProfileCompletionSummary | null>(
    null,
  );
  const [hasProfile, setHasProfile] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    candidateProfileService
      .getMyProfile()
      .then((res) => {
        if (!cancelled) {
          setCompletion(res.completion);
          setHasProfile(res.hasProfile);
        }
      })
      .catch(() => {
        // Keep dashboard resilient if profile summary call fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Candidate Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Welcome back, {user.fullName}. Manage your job seeker workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="indigo">Candidate Workspace</Badge>
          <LinkButton to="/dashboard/profile" variant="primary" size="sm">
            {hasProfile ? 'Edit Profile' : 'Complete Profile'}
          </LinkButton>
          <LinkButton to="/dashboard/settings" variant="outline" size="sm">
            Account &amp; Security
          </LinkButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Profile Completion"
          value={completion ? `${completion.percentage}%` : '—'}
          badge={
            completion ? (
              <Badge variant={completion.percentage >= 100 ? 'success' : 'indigo'}>
                {completion.percentage >= 100 ? 'Complete' : 'In Progress'}
              </Badge>
            ) : undefined
          }
          helperText={
            completion
              ? `${completion.completedSections.length} of ${
                  completion.completedSections.length +
                  completion.missingSections.length
                } sections saved`
              : 'Manage your student profile'
          }
        />
        <StatCard
          label="Account Status"
          value={user.accountStatus.toUpperCase()}
          badge={<AccountStatusBadge status={user.accountStatus} />}
          helperText="Verified candidate identity"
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

      <SessionActionsCard compact />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Student Profile
            </h3>
            <Badge variant={hasProfile ? 'success' : 'indigo'}>
              {hasProfile ? 'Active' : 'Action Needed'}
            </Badge>
          </div>
          <p className="text-sm text-slate-600">
            Maintain your career summary, contact details, links, and role
            preferences.
          </p>
          <div>
            <LinkButton to="/dashboard/profile" variant="outline" size="sm">
              Manage Profile
            </LinkButton>
          </div>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Jobs &amp; Internships
            </h3>
            <Badge variant="neutral">Upcoming</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Browse verified internship and full-time openings with role,
            workplace, and skill filters.
          </p>
        </Card>

        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              My Applications
            </h3>
            <Badge variant="neutral">Upcoming</Badge>
          </div>
          <p className="text-sm text-slate-600">
            Track submitted applications and status updates across hiring
            pipelines.
          </p>
        </Card>
      </div>
    </div>
  );
}
