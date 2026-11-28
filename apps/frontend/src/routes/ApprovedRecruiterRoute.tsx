import { Outlet } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';

/**
 * Gates recruiter publishing and applicant-review routes until an administrator
 * sets recruiterStatus to 'approved' (matching backend requireApprovedRecruiter).
 */
export function ApprovedRecruiterRoute() {
  const { user } = useAuth();

  if (!user || user.role !== 'recruiter') {
    return null;
  }

  if (user.recruiterStatus === 'approved') {
    return <Outlet />;
  }

  const isRejected = user.recruiterStatus === 'rejected';

  return (
    <div className="mx-auto max-w-xl py-10">
      <Card padding="lg" className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
          {isRejected ? 'Verification Rejected' : 'Approval Required'}
        </p>
        <h1 className="text-xl font-bold text-slate-900">
          {isRejected
            ? 'Recruiter Publishing Restricted'
            : 'Recruiter Verification Pending'}
        </h1>

        <Alert variant={isRejected ? 'error' : 'warning'}>
          {isRejected
            ? user.recruiterApproval?.rejectionReason ||
              'Your recruiter verification request was rejected. Opportunity publishing remains disabled.'
            : 'An administrator must approve your recruiter account before you can create or publish opportunities.'}
        </Alert>

        <div className="pt-2">
          <LinkButton to="/recruiter" variant="primary" size="sm">
            Return to Recruiter Overview
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
