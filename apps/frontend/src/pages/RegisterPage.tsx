import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { extractApiError } from '../utils/apiError';
import { getRoleDashboardPath } from '../utils/rolePaths';
import {
  isHttpOrHttpsUrl,
  isStrongPassword,
  isValidEmail,
} from '../utils/validators';

type RegisterRole = 'job_seeker' | 'recruiter';

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
  companyName?: string;
  companyWebsite?: string;
  designation?: string;
}

export function RegisterPage() {
  useDocumentTitle('Create Account');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRole: RegisterRole =
    searchParams.get('role') === 'recruiter' ? 'recruiter' : 'job_seeker';

  const [role, setRole] = useState<RegisterRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [designation, setDesignation] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateClient(): FormErrors {
    const errors: FormErrors = {};

    if (fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!email.trim() || !isValidEmail(email)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!isStrongPassword(password)) {
      errors.password =
        'Password must be 8-72 characters and include uppercase, lowercase, and a number.';
    }

    if (role === 'recruiter') {
      if (companyName.trim().length < 2) {
        errors.companyName =
          'Company name is required for recruiter accounts (at least 2 characters).';
      }
      if (companyWebsite.trim() && !isHttpOrHttpsUrl(companyWebsite)) {
        errors.companyWebsite =
          'Company website must be a valid URL starting with http:// or https://.';
      }
    }

    return errors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const user = await register(
        role === 'recruiter'
          ? {
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              role: 'recruiter',
              companyName: companyName.trim(),
              companyWebsite: companyWebsite.trim() || undefined,
              designation: designation.trim() || undefined,
            }
          : {
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              role: 'job_seeker',
            },
      );

      navigate(getRoleDashboardPath(user.role), { replace: true });
    } catch (error) {
      const normalized = extractApiError(error);
      setFormError(normalized.message);

      const mappedErrors: FormErrors = {};
      for (const [key, messages] of Object.entries(normalized.fieldErrors)) {
        if (messages && messages.length > 0) {
          mappedErrors[key as keyof FormErrors] = messages[0];
        }
      }
      if (Object.keys(mappedErrors).length > 0) {
        setFieldErrors(mappedErrors);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-6 sm:py-14">
      <Card padding="lg" className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create your account
          </h1>
          <p className="text-sm text-slate-600">
            Choose your account type to join JOB SEEKER.
          </p>
        </div>

        {/* Role Selector */}
        <div
          role="group"
          aria-label="Account role selection"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            aria-pressed={role === 'job_seeker'}
            onClick={() => {
              setRole('job_seeker');
              setFieldErrors({});
              setFormError(null);
            }}
            className={`rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              role === 'job_seeker'
                ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-sm font-semibold text-slate-900">Job Seeker</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Find internships &amp; jobs
            </p>
          </button>

          <button
            type="button"
            aria-pressed={role === 'recruiter'}
            onClick={() => {
              setRole('recruiter');
              setFieldErrors({});
              setFormError(null);
            }}
            className={`rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              role === 'recruiter'
                ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-sm font-semibold text-slate-900">Recruiter</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Hire for your organization
            </p>
          </button>
        </div>

        {role === 'recruiter' && (
          <Alert variant="info">
            New recruiter accounts start in <strong>pending</strong> status and
            require administrator approval before publishing opportunities.
          </Alert>
        )}

        {formError && (
          <Alert variant="error" title="Registration failed">
            {formError}
          </Alert>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <Input
            label="Full name"
            name="fullName"
            autoComplete="name"
            required
            placeholder="Jane Doe"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
          />

          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="jane@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
          />

          <Input
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            placeholder="At least 8 characters"
            hint="Use 8-72 characters with at least one uppercase letter, lowercase letter, and number."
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

          {role === 'recruiter' && (
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <Input
                label="Company name"
                name="companyName"
                required
                placeholder="Acme Corporation"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                error={fieldErrors.companyName}
              />

              <Input
                label="Company website"
                name="companyWebsite"
                type="url"
                placeholder="https://acme.example"
                hint="Optional. Must start with http:// or https://"
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
                error={fieldErrors.companyWebsite}
              />

              <Input
                label="Your designation"
                name="designation"
                placeholder="Talent Acquisition Lead"
                hint="Optional"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                error={fieldErrors.designation}
              />
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
          >
            {role === 'recruiter'
              ? 'Create Recruiter Account'
              : 'Create Candidate Account'}
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
