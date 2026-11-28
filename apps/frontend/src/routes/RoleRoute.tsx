import { Outlet } from 'react-router-dom';
import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { UserRole } from '../types/auth';
import { getRoleDashboardPath, getRoleDisplayLabel } from '../utils/rolePaths';

interface RoleRouteProps {
  allowedRoles: UserRole[];
}

export function RoleRoute({ allowedRoles }: RoleRouteProps) {
  const { user } = useAuth();
  const isDenied = user !== null && !allowedRoles.includes(user.role);

  useDocumentTitle(isDenied ? 'Access Restricted' : undefined);

  if (!user) {
    return null;
  }

  if (isDenied) {
    const homePath = getRoleDashboardPath(user.role);

    return (
      <div className="mx-auto max-w-lg py-12">
        <Card padding="lg" className="text-center space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-600">
            Access Restricted (403)
          </p>
          <h1 className="text-xl font-bold text-slate-900">
            Insufficient Role Permissions
          </h1>
          <p className="text-sm text-slate-600">
            Your account is signed in as{' '}
            <span className="font-semibold text-slate-900">
              {getRoleDisplayLabel(user.role)}
            </span>
            , which does not have access to this workspace area.
          </p>
          <div className="pt-2">
            <LinkButton to={homePath} variant="primary">
              Go to My Dashboard
            </LinkButton>
          </div>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
