import { useEffect, useState, type FormEvent } from 'react';
import { TagInput } from '../../components/shared/TagInput';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { BriefcaseIcon } from '../../components/ui/Icons';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { candidateProfileService } from '../../services/candidateProfileService';
import type {
  CandidateProfileData,
  EmploymentTypePreference,
} from '../../types/profile';
import { extractApiError } from '../../utils/apiError';
import {
  isHttpOrHttpsUrl,
  isValidPhoneNumber,
} from '../../utils/validators';

interface ProfileInfoSectionProps {
  data: CandidateProfileData;
  onUpdated: (nextData: CandidateProfileData) => void;
}

interface FormState {
  fullName: string;
  headline: string;
  bio: string;
  phoneNumber: string;
  profilePhotoUrl: string;
  city: string;
  state: string;
  country: string;
  linkedin: string;
  github: string;
  portfolio: string;
  preferredRoles: string[];
  preferredEmploymentTypes: EmploymentTypePreference[];
  preferredLocations: string[];
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

function buildInitialFormState(data: CandidateProfileData): FormState {
  const { user, profile } = data;
  return {
    fullName: user.fullName ?? '',
    headline: profile?.headline ?? '',
    bio: profile?.bio ?? '',
    phoneNumber: profile?.phoneNumber ?? '',
    profilePhotoUrl: profile?.profilePhotoUrl ?? '',
    city: profile?.location?.city ?? '',
    state: profile?.location?.state ?? '',
    country: profile?.location?.country ?? '',
    linkedin: profile?.socialLinks?.linkedin ?? '',
    github: profile?.socialLinks?.github ?? '',
    portfolio: profile?.socialLinks?.portfolio ?? '',
    preferredRoles: profile?.preferredRoles ?? [],
    preferredEmploymentTypes: profile?.preferredEmploymentTypes ?? [],
    preferredLocations: profile?.preferredLocations ?? [],
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'JS';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileInfoSection({
  data,
  onUpdated,
}: ProfileInfoSectionProps) {
  const { refreshCurrentUser } = useAuth();
  const { showToast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<FormState>(() => buildInitialFormState(data));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setForm(buildInitialFormState(data));
    }
  }, [data, isEditing]);

  function startEditing() {
    setForm(buildInitialFormState(data));
    setFieldErrors({});
    setFormError(null);
    setSaveSuccess(null);
    setIsEditing(true);
  }

  function handleCancel() {
    setForm(buildInitialFormState(data));
    setFieldErrors({});
    setFormError(null);
    setIsEditing(false);
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};

    if (form.fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    } else if (form.fullName.trim().length > 100) {
      errors.fullName = 'Full name cannot exceed 100 characters.';
    }

    if (form.headline.trim() && form.headline.trim().length < 2) {
      errors.headline = 'Professional headline must be at least 2 characters.';
    }

    if (form.bio.trim() && form.bio.trim().length < 10) {
      errors.bio = 'Career objective must be at least 10 characters when provided.';
    }

    if (form.phoneNumber.trim() && !isValidPhoneNumber(form.phoneNumber)) {
      errors.phoneNumber =
        'Enter a valid phone number (7–20 digits and separators).';
    }

    const urlChecks: Array<[keyof FormState, string, string]> = [
      ['profilePhotoUrl', form.profilePhotoUrl, 'Profile photo URL'],
      ['linkedin', form.linkedin, 'LinkedIn URL'],
      ['github', form.github, 'GitHub URL'],
      ['portfolio', form.portfolio, 'Portfolio URL'],
    ];

    for (const [key, value, label] of urlChecks) {
      if (value.trim() && !isHttpOrHttpsUrl(value)) {
        errors[key] = `${label} must start with http:// or https://.`;
      }
    }

    const shortLocationFields: Array<[keyof FormState, string, string]> = [
      ['city', form.city, 'City'],
      ['state', form.state, 'State'],
      ['country', form.country, 'Country'],
    ];
    for (const [key, value, label] of shortLocationFields) {
      if (value.trim() && value.trim().length < 2) {
        errors[key] = `${label} must be at least 2 characters.`;
      }
    }

    return errors;
  }

  function toggleEmploymentType(type: EmploymentTypePreference) {
    setForm((prev) => {
      const exists = prev.preferredEmploymentTypes.includes(type);
      return {
        ...prev,
        preferredEmploymentTypes: exists
          ? prev.preferredEmploymentTypes.filter((item) => item !== type)
          : [...prev.preferredEmploymentTypes, type],
      };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaveSuccess(null);

    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError('Please review the highlighted fields before saving.');
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    try {
      const updated = await candidateProfileService.saveMyProfile({
        fullName: form.fullName.trim(),
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        phoneNumber: form.phoneNumber.trim(),
        profilePhotoUrl: form.profilePhotoUrl.trim(),
        location: {
          city: form.city.trim(),
          state: form.state.trim(),
          country: form.country.trim(),
        },
        socialLinks: {
          linkedin: form.linkedin.trim(),
          github: form.github.trim(),
          portfolio: form.portfolio.trim(),
        },
        preferredRoles: form.preferredRoles,
        preferredEmploymentTypes: form.preferredEmploymentTypes,
        preferredLocations: form.preferredLocations,
      });

      onUpdated(updated);
      await refreshCurrentUser();
      setIsEditing(false);
      const message = 'Student profile saved successfully.';
      setSaveSuccess(message);
      showToast({ variant: 'success', message });
    } catch (error) {
      const normalized = extractApiError(error);
      setFormError(normalized.message);

      const mappedErrors: FieldErrors = {};
      for (const [key, messages] of Object.entries(normalized.fieldErrors)) {
        if (messages && messages.length > 0 && key in form) {
          mappedErrors[key as keyof FormState] = messages[0];
        }
      }
      if (Object.keys(mappedErrors).length > 0) {
        setFieldErrors(mappedErrors);
      }
    } finally {
      setIsSaving(false);
    }
  }

  if (!data.hasProfile && !isEditing) {
    return (
      <EmptyState
        icon={<BriefcaseIcon className="h-5 w-5" />}
        title="Complete your student profile"
        description="Add your headline, career objective, contact details, online links, and role preferences so recruiters can understand your background."
        action={
          <Button variant="primary" onClick={startEditing}>
            Set Up Profile
          </Button>
        }
      />
    );
  }

  if (isEditing) {
    return (
      <Card className="space-y-6">
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {data.hasProfile ? 'Edit Student Profile' : 'Create Student Profile'}
            </h2>
            <p className="text-xs text-slate-600">
              Your email ({data.user.email}) is tied to your login account and
              remains unchanged.
            </p>
          </div>
        </div>

        {formError && (
          <Alert variant="error" title="Could not save profile">
            {formError}
          </Alert>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
          {/* Identity & Headline */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Personal &amp; Career Overview
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                name="fullName"
                required
                value={form.fullName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fullName: e.target.value }))
                }
                error={fieldErrors.fullName}
              />

              <Input
                label="Phone number"
                name="phoneNumber"
                type="tel"
                placeholder="+91 9876543210"
                value={form.phoneNumber}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, phoneNumber: e.target.value }))
                }
                error={fieldErrors.phoneNumber}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Professional headline"
                name="headline"
                placeholder="Final-Year CS Student • Backend & React Developer"
                value={form.headline}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, headline: e.target.value }))
                }
                error={fieldErrors.headline}
              />

              <Input
                label="Profile photo URL"
                name="profilePhotoUrl"
                type="url"
                placeholder="https://example.com/photo.jpg"
                hint="Optional HTTP/HTTPS image URL"
                value={form.profilePhotoUrl}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    profilePhotoUrl: e.target.value,
                  }))
                }
                error={fieldErrors.profilePhotoUrl}
              />
            </div>

            <Textarea
              label="Career objective"
              name="bio"
              rows={4}
              placeholder="Summarize your technical focus, degree progress, and the roles or internships you are targeting..."
              hint="10–2000 characters when provided."
              value={form.bio}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, bio: e.target.value }))
              }
              error={fieldErrors.bio}
            />
          </div>

          {/* Location */}
          <div className="space-y-4 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-slate-900">Location</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="City"
                name="city"
                placeholder="Bengaluru"
                value={form.city}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, city: e.target.value }))
                }
                error={fieldErrors.city}
              />
              <Input
                label="State / Region"
                name="state"
                placeholder="Karnataka"
                value={form.state}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, state: e.target.value }))
                }
                error={fieldErrors.state}
              />
              <Input
                label="Country"
                name="country"
                placeholder="India"
                value={form.country}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, country: e.target.value }))
                }
                error={fieldErrors.country}
              />
            </div>
          </div>

          {/* Social Links */}
          <div className="space-y-4 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Online Profiles
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="LinkedIn URL"
                name="linkedin"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={form.linkedin}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, linkedin: e.target.value }))
                }
                error={fieldErrors.linkedin}
              />
              <Input
                label="GitHub URL"
                name="github"
                type="url"
                placeholder="https://github.com/username"
                value={form.github}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, github: e.target.value }))
                }
                error={fieldErrors.github}
              />
              <Input
                label="Portfolio URL"
                name="portfolio"
                type="url"
                placeholder="https://portfolio.dev"
                value={form.portfolio}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, portfolio: e.target.value }))
                }
                error={fieldErrors.portfolio}
              />
            </div>
          </div>

          {/* Job Preferences */}
          <div className="space-y-4 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Job &amp; Internship Preferences
            </h3>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700">
                Preferred employment types
              </legend>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ['internship', 'Internship'],
                    ['job', 'Full-Time Job'],
                  ] as const
                ).map(([value, label]) => {
                  const checked = form.preferredEmploymentTypes.includes(value);
                  return (
                    <label
                      key={value}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm transition-colors ${
                        checked
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmploymentType(value)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TagInput
                label="Preferred job roles"
                values={form.preferredRoles}
                onChange={(next) =>
                  setForm((prev) => ({ ...prev, preferredRoles: next }))
                }
                placeholder="e.g. Frontend Intern"
                hint="Press Enter or click Add (up to 10 roles)."
                error={fieldErrors.preferredRoles}
              />

              <TagInput
                label="Preferred locations"
                values={form.preferredLocations}
                onChange={(next) =>
                  setForm((prev) => ({ ...prev, preferredLocations: next }))
                }
                placeholder="e.g. Remote, Bengaluru"
                hint="Press Enter or click Add (up to 10 locations)."
                error={fieldErrors.preferredLocations}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              Save Profile
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  const profile = data.profile!;
  const formattedLocation = [
    profile.location?.city,
    profile.location?.state,
    profile.location?.country,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="space-y-6">
      {saveSuccess && <Alert variant="success">{saveSuccess}</Alert>}

      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          {profile.profilePhotoUrl ? (
            <img
              src={profile.profilePhotoUrl}
              alt={`${data.user.fullName} avatar`}
              className="h-14 w-14 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-base font-bold text-indigo-700 border border-indigo-200">
              {getInitials(data.user.fullName)}
            </div>
          )}

          <div className="space-y-1 min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">
              {data.user.fullName}
            </h2>
            <p className="text-sm font-medium text-slate-700">
              {profile.headline || 'No professional headline added yet'}
            </p>
            <p className="text-xs text-slate-500 break-all">{data.user.email}</p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={startEditing}
          className="self-start"
        >
          Edit Profile
        </Button>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Career Objective
        </h3>
        <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
          {profile.bio || 'No career objective added yet.'}
        </p>
      </div>

      <dl className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-slate-500">Phone</dt>
          <dd className="mt-0.5 text-slate-900">
            {profile.phoneNumber || 'Not provided'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Location</dt>
          <dd className="mt-0.5 text-slate-900">
            {formattedLocation || 'Not provided'}
          </dd>
        </div>
      </dl>

      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Online Profiles
        </h3>
        <div className="flex flex-wrap gap-3 text-sm">
          {profile.socialLinks?.linkedin && (
            <a
              href={profile.socialLinks.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:text-indigo-500 hover:underline"
            >
              LinkedIn
            </a>
          )}
          {profile.socialLinks?.github && (
            <a
              href={profile.socialLinks.github}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:text-indigo-500 hover:underline"
            >
              GitHub
            </a>
          )}
          {profile.socialLinks?.portfolio && (
            <a
              href={profile.socialLinks.portfolio}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:text-indigo-500 hover:underline"
            >
              Portfolio
            </a>
          )}
          {!profile.socialLinks?.linkedin &&
            !profile.socialLinks?.github &&
            !profile.socialLinks?.portfolio && (
              <span className="text-slate-500">No external links added.</span>
            )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Employment Types
          </h3>
          {profile.preferredEmploymentTypes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.preferredEmploymentTypes.map((type) => (
                <Badge key={type} variant="indigo">
                  {type === 'job' ? 'Full-Time Job' : 'Internship'}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Any type</p>
          )}
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Preferred Roles
          </h3>
          {profile.preferredRoles.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.preferredRoles.map((role) => (
                <Badge key={role} variant="neutral">
                  {role}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Not specified</p>
          )}
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Preferred Locations
          </h3>
          {profile.preferredLocations.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.preferredLocations.map((loc) => (
                <Badge key={loc} variant="neutral">
                  {loc}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Not specified</p>
          )}
        </div>
      </div>
    </Card>
  );
}
