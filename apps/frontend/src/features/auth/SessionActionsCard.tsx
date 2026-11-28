import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccountStatusBadge } from '../../components/shared/StatusBadge';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../utils/apiError';

interface SessionActionsCardProps {
  compact?: boolean;
}

export function SessionActionsCard({ compact = false }: SessionActionsCardProps) {
  const { user, refreshCurrentUser, logout, logoutAll } = useAuth();
  const { showToast } = useToast();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isConfirmLogoutAllOpen, setIsConfirmLogoutAllOpen] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  async function handleVerifySession() {
    setIsVerifying(true);
    setFeedback(null);
    try {
      const freshUser = await refreshCurrentUser();
      if (freshUser) {
        const message = `Active session confirmed at ${new Date().toLocaleTimeString()}.`;
        setFeedback({
          variant: 'success',
          message,
        });
        showToast({ variant: 'success', message });
      } else {
        navigate('/login');
      }
    } catch (error) {
      const message = extractApiError(error).message;
      setFeedback({
        variant: 'error',
        message,
      });
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login');
    } finally {
      setIsLoggingOut(false);
    }
  }

  async function handleConfirmLogoutAll() {
    setIsLoggingOutAll(true);
    setFeedback(null);
    try {
      await logoutAll();
      setIsConfirmLogoutAllOpen(false);
      navigate('/login');
    } catch (error) {
      const message = extractApiError(error).message;
      setIsConfirmLogoutAllOpen(false);
      setFeedback({
        variant: 'error',
        message,
      });
      showToast({ variant: 'error', title: 'Session error', message });
    } finally {
      setIsLoggingOutAll(false);
    }
  }

  return (
    <>
      <Card className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Account &amp; Session Security
            </h2>
            <p className="text-xs text-slate-600">
              Manage your active session and account authentication status.
            </p>
          </div>
          <AccountStatusBadge status={user.accountStatus} />
        </div>

        {!compact && (
          <dl className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500">Full Name</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Email</dt>
              <dd className="mt-0.5 text-slate-900 break-all">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Last Sign-In</dt>
              <dd className="mt-0.5 text-slate-900 tabular-nums">
                {user.lastLoginAt
                  ? new Date(user.lastLoginAt).toLocaleString()
                  : 'Current initial session'}
              </dd>
            </div>
          </dl>
        )}

        {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="outline"
            size="sm"
            isLoading={isVerifying}
            onClick={() => void handleVerifySession()}
          >
            Check Session Status
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={isLoggingOut}
            onClick={() => void handleLogout()}
          >
            Sign out
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setIsConfirmLogoutAllOpen(true)}
          >
            Sign out all devices
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        isOpen={isConfirmLogoutAllOpen}
        onClose={() => setIsConfirmLogoutAllOpen(false)}
        onConfirm={() => void handleConfirmLogoutAll()}
        title="Sign out from all devices?"
        description="This immediately revokes every active session on your account across all browsers and devices. You will need to sign in again."
        confirmLabel="Sign out all devices"
        variant="danger"
        isConfirming={isLoggingOutAll}
      />
    </>
  );
}
