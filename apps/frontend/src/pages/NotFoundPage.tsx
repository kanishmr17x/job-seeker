import { LinkButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getRoleDashboardPath } from '../utils/rolePaths';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');
  const { user, isAuthenticated } = useAuth();

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card padding="lg" className="text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          404 &mdash; Not Found
        </p>
        <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="text-sm text-slate-600">
          The page you requested does not exist or may have moved.
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          {isAuthenticated && user && (
            <LinkButton to={getRoleDashboardPath(user.role)} variant="primary">
              Go to Workspace
            </LinkButton>
          )}
          <LinkButton
            to="/"
            variant={isAuthenticated ? 'outline' : 'primary'}
          >
            Back to Home
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
