import type { UserRole } from '../types/auth';

export function getRoleDashboardPath(role: UserRole): string {
  switch (role) {
    case 'recruiter':
      return '/recruiter';
    case 'admin':
      return '/admin';
    case 'job_seeker':
    default:
      return '/dashboard';
  }
}

export function getRoleSettingsPath(role: UserRole): string {
  return `${getRoleDashboardPath(role)}/settings`;
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'recruiter':
      return 'Recruiter';
    case 'admin':
      return 'Administrator';
    case 'job_seeker':
    default:
      return 'Job Seeker';
  }
}
