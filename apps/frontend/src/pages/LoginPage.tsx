import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { extractApiError } from '../utils/apiError';
import { getRoleDashboardPath } from '../utils/rolePaths';
import { isValidEmail } from '../utils/validators';

interface LoginLocationState {
  from?: {
    pathname?: string;
  };
}

export function LoginPage() {
  useDocumentTitle('Sign In');
  const { login, authNotice, clearAuthNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LoginLocationState | null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    clearAuthNotice();

    const clientErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !isValidEmail(email)) {
      clientErrors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      clientErrors.password = 'Password is required.';
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const user = await login({
        email: email.trim(),
        password,
      });

      const requestedPath = state?.from?.pathname;
      const targetPath =
        requestedPath && requestedPath !== '/login' && requestedPath !== '/register'
          ? requestedPath
          : getRoleDashboardPath(user.role);

      navigate(targetPath, { replace: true });
    } catch (error) {
      const normalized = extractApiError(error);
      setFormError(normalized.message);

      if (normalized.fieldErrors.email?.[0] || normalized.fieldErrors.password?.[0]) {
        setFieldErrors({
          email: normalized.fieldErrors.email?.[0],
          password: normalized.fieldErrors.password?.[0],
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16">
      <Card padding="lg" className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sign in to JOB SEEKER
          </h1>
          <p className="text-sm text-slate-600">
            Enter your email and password to access your workspace.
          </p>
        </div>

        {authNotice && !formError && (
          <Alert variant={authNotice.variant}>{authNotice.message}</Alert>
        )}

        {formError && (
          <Alert variant="error" title="Sign in failed">
            {formError}
          </Alert>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
          />

          <Input
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            rightElement={
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            }
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
          >
            Sign in
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
