import type {
  RecruiterStatus,
  UserAccountStatus,
  UserRole,
} from '../../types/auth';
import { getRoleDisplayLabel } from '../../utils/rolePaths';
import { Badge } from '../ui/Badge';

export function RoleBadge({ role }: { role: UserRole }) {
  return <Badge variant="indigo">{getRoleDisplayLabel(role)}</Badge>;
}

export function AccountStatusBadge({ status }: { status: UserAccountStatus }) {
  const variant =
    status === 'active' ? 'success' : status === 'suspended' ? 'warning' : 'danger';

  return <Badge variant={variant}>Account: {status}</Badge>;
}

export function RecruiterStatusBadge({
  status,
  prefix = '',
}: {
  status: RecruiterStatus;
  prefix?: string;
}) {
  const variant =
    status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'warning';

  const text = prefix ? `${prefix}${status.toUpperCase()}` : status;
  return <Badge variant={variant}>{text}</Badge>;
}
