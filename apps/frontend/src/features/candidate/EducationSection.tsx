import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { useToast } from '../../hooks/useToast';
import { candidateProfileService } from '../../services/candidateProfileService';
import type {
  CandidateEducation,
  CandidateProfileData,
} from '../../types/profile';
import { extractApiError } from '../../utils/apiError';

interface EducationSectionProps {
  data: CandidateProfileData;
  onUpdated: (nextData: CandidateProfileData) => void;
}

interface EducationFormState {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
  isCurrent: boolean;
  grade: string;
}

type EducationFieldErrors = Partial<Record<keyof EducationFormState, string>>;

const EMPTY_FORM: EducationFormState = {
  institution: '',
  degree: '',
  fieldOfStudy: '',
  startYear: '',
  endYear: '',
  isCurrent: false,
  grade: '',
};

function toFormState(entry: CandidateEducation | null): EducationFormState {
  if (!entry) {
    return EMPTY_FORM;
  }
  return {
    institution: entry.institution,
    degree: entry.degree,
    fieldOfStudy: entry.fieldOfStudy,
    startYear: String(entry.startYear),
    endYear: entry.endYear ? String(entry.endYear) : '',
    isCurrent: entry.isCurrent,
    grade: entry.grade ?? '',
  };
}

export function EducationSection({ data, onUpdated }: EducationSectionProps) {
  const { showToast } = useToast();
  const educationList = data.profile?.education ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CandidateEducation | null>(
    null,
  );
  const [form, setForm] = useState<EducationFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<EducationFieldErrors>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [deletingEntry, setDeletingEntry] = useState<CandidateEducation | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);

  function openAddModal() {
    setEditingEntry(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setModalError(null);
    setModalOpen(true);
  }

  function openEditModal(entry: CandidateEducation) {
    setEditingEntry(entry);
    setForm(toFormState(entry));
    setFieldErrors({});
    setModalError(null);
    setModalOpen(true);
  }

  function validateForm(): EducationFieldErrors {
    const errors: EducationFieldErrors = {};
    const maxYear = new Date().getFullYear() + 10;

    if (form.institution.trim().length < 2) {
      errors.institution = 'Institution name must be at least 2 characters.';
    }
    if (form.degree.trim().length < 2) {
      errors.degree = 'Degree must be at least 2 characters.';
    }
    if (form.fieldOfStudy.trim().length < 2) {
      errors.fieldOfStudy = 'Field of study must be at least 2 characters.';
    }

    const startNum = Number(form.startYear);
    if (
      !form.startYear.trim() ||
      !Number.isInteger(startNum) ||
      startNum < 1950 ||
      startNum > maxYear
    ) {
      errors.startYear = `Enter a valid start year between 1950 and ${maxYear}.`;
    }

    if (form.endYear.trim()) {
      const endNum = Number(form.endYear);
      if (!Number.isInteger(endNum) || endNum < 1950 || endNum > maxYear) {
        errors.endYear = `Enter a valid end year between 1950 and ${maxYear}.`;
      } else if (!errors.startYear && endNum < startNum) {
        errors.endYear = 'End year cannot be earlier than start year.';
      }
    }

    return errors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setModalError(null);

    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    const payload = {
      institution: form.institution.trim(),
      degree: form.degree.trim(),
      fieldOfStudy: form.fieldOfStudy.trim(),
      startYear: Number(form.startYear),
      endYear: form.endYear.trim() ? Number(form.endYear) : null,
      isCurrent: form.isCurrent,
      grade: form.grade.trim(),
    };

    try {
      const updated = editingEntry
        ? await candidateProfileService.updateEducation(editingEntry.id, payload)
        : await candidateProfileService.addEducation(payload);

      onUpdated(updated);
      setModalOpen(false);
      showToast({
        variant: 'success',
        message: editingEntry
          ? 'Education record updated.'
          : 'Education record added.',
      });
    } catch (error) {
      const normalized = extractApiError(error);
      setModalError(normalized.message);

      const mapped: EducationFieldErrors = {};
      for (const [key, messages] of Object.entries(normalized.fieldErrors)) {
        if (messages && messages.length > 0 && key in form) {
          mapped[key as keyof EducationFormState] = messages[0];
        }
      }
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingEntry) {
      return;
    }

    setIsDeleting(true);
    setSectionError(null);
    try {
      const updated = await candidateProfileService.deleteEducation(
        deletingEntry.id,
      );
      onUpdated(updated);
      setDeletingEntry(null);
      showToast({
        variant: 'success',
        message: 'Education record deleted.',
      });
    } catch (error) {
      const message = extractApiError(error).message;
      setDeletingEntry(null);
      setSectionError(message);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Card className="space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Education</h2>
            <p className="text-xs text-slate-600">
              Degrees, universities, coursework, and expected graduation dates.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={openAddModal}>
            Add Education
          </Button>
        </div>

        {sectionError && <Alert variant="error">{sectionError}</Alert>}

        {educationList.length === 0 ? (
          <EmptyState
            title="No education added yet"
            description="Add your current or completed academic degrees so recruiters can evaluate your academic background."
            action={
              <Button variant="primary" size="sm" onClick={openAddModal}>
                Add Education
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100" aria-label="Education history">
            {educationList.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {entry.institution}
                    </h3>
                    {entry.isCurrent && (
                      <Badge variant="indigo">Currently Enrolled</Badge>
                    )}
                  </div>
                  <p className="text-sm text-slate-700">
                    {entry.degree} &bull; {entry.fieldOfStudy}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="tabular-nums">
                      {entry.startYear} &ndash;{' '}
                      {entry.endYear
                        ? entry.isCurrent
                          ? `${entry.endYear} (Expected)`
                          : entry.endYear
                        : 'Present'}
                    </span>
                    {entry.grade && (
                      <Badge variant="neutral">Grade: {entry.grade}</Badge>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(entry)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                    onClick={() => setDeletingEntry(entry)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!isSaving) {
            setModalOpen(false);
          }
        }}
        title={editingEntry ? 'Edit Education' : 'Add Education'}
        description="Provide accurate institution, degree, and timeline details."
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="education-form"
              variant="primary"
              size="sm"
              isLoading={isSaving}
            >
              {editingEntry ? 'Save Education' : 'Add Education'}
            </Button>
          </>
        }
      >
        <form
          id="education-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="space-y-4"
        >
          {modalError && <Alert variant="error">{modalError}</Alert>}

          <Input
            label="Institution"
            name="institution"
            required
            placeholder="National Institute of Technology"
            value={form.institution}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, institution: e.target.value }))
            }
            error={fieldErrors.institution}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Degree"
              name="degree"
              required
              placeholder="B.Tech"
              value={form.degree}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, degree: e.target.value }))
              }
              error={fieldErrors.degree}
            />

            <Input
              label="Field of study"
              name="fieldOfStudy"
              required
              placeholder="Computer Science"
              value={form.fieldOfStudy}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, fieldOfStudy: e.target.value }))
              }
              error={fieldErrors.fieldOfStudy}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start year"
              name="startYear"
              type="number"
              required
              placeholder="2023"
              value={form.startYear}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, startYear: e.target.value }))
              }
              error={fieldErrors.startYear}
            />

            <Input
              label={form.isCurrent ? 'Expected graduation year' : 'End year'}
              name="endYear"
              type="number"
              placeholder="2027"
              hint="Optional if ongoing"
              value={form.endYear}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, endYear: e.target.value }))
              }
              error={fieldErrors.endYear}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isCurrent}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, isCurrent: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>I am currently studying here</span>
          </label>

          <Input
            label="Grade / CGPA"
            name="grade"
            placeholder="8.9 CGPA"
            hint="Optional"
            value={form.grade}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, grade: e.target.value }))
            }
            error={fieldErrors.grade}
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete education entry?"
        description={
          deletingEntry
            ? `Remove ${deletingEntry.degree} in ${deletingEntry.fieldOfStudy} at ${deletingEntry.institution} from your profile?`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
        isConfirming={isDeleting}
      />
    </>
  );
}
