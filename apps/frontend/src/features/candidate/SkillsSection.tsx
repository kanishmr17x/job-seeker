import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { CloseIcon } from '../../components/ui/Icons';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { useToast } from '../../hooks/useToast';
import { candidateProfileService } from '../../services/candidateProfileService';
import type {
  CandidateProfileData,
  CandidateSkillItem,
  SkillCategory,
} from '../../types/profile';
import { extractApiError } from '../../utils/apiError';

interface SkillsSectionProps {
  data: CandidateProfileData;
  onUpdated: (nextData: CandidateProfileData) => void;
}

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: 'technical', label: 'Technical' },
  { value: 'tools', label: 'Tools & Platforms' },
  { value: 'soft_skills', label: 'Soft Skills' },
  { value: 'languages', label: 'Languages' },
  { value: 'domain', label: 'Domain Knowledge' },
  { value: 'other', label: 'Other' },
];

const CATEGORY_LABELS: Record<SkillCategory, string> = {
  technical: 'Technical',
  tools: 'Tools & Platforms',
  soft_skills: 'Soft Skills',
  languages: 'Languages',
  domain: 'Domain Knowledge',
  other: 'Other',
};

export function SkillsSection({ data, onUpdated }: SkillsSectionProps) {
  const { showToast } = useToast();
  const skillItems = data.profile?.skillItems ?? [];

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<SkillCategory>('technical');
  const [addError, setAddError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const [activeFilter, setActiveFilter] = useState<'all' | SkillCategory>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const [editingSkill, setEditingSkill] = useState<CandidateSkillItem | null>(
    null,
  );
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<SkillCategory>('technical');
  const [editError, setEditError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddError(null);
    setSectionError(null);

    const cleaned = newName.trim();
    if (!cleaned) {
      setAddError('Skill name is required.');
      return;
    }
    if (cleaned.length > 60) {
      setAddError('Skill name cannot exceed 60 characters.');
      return;
    }

    const exists = skillItems.some(
      (item) => item.name.trim().toLowerCase() === cleaned.toLowerCase(),
    );
    if (exists) {
      setAddError('This skill is already listed on your profile.');
      return;
    }

    setIsAdding(true);
    try {
      const updated = await candidateProfileService.addSkill({
        name: cleaned,
        category: newCategory,
      });
      onUpdated(updated);
      setNewName('');
      showToast({ variant: 'success', message: `Added skill "${cleaned}".` });
    } catch (error) {
      const normalized = extractApiError(error);
      setAddError(normalized.fieldErrors.name?.[0] ?? normalized.message);
    } finally {
      setIsAdding(false);
    }
  }

  function openEditModal(item: CandidateSkillItem) {
    setEditingSkill(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditError(null);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSkill) {
      return;
    }
    setEditError(null);

    const cleaned = editName.trim();
    if (!cleaned) {
      setEditError('Skill name is required.');
      return;
    }
    if (cleaned.length > 60) {
      setEditError('Skill name cannot exceed 60 characters.');
      return;
    }

    const collision = skillItems.some(
      (other) =>
        other.id !== editingSkill.id &&
        other.name.trim().toLowerCase() === cleaned.toLowerCase(),
    );
    if (collision) {
      setEditError('Another entry with this skill name already exists.');
      return;
    }

    setIsUpdating(true);
    try {
      const updated = await candidateProfileService.updateSkill(
        editingSkill.id,
        {
          name: cleaned,
          category: editCategory,
        },
      );
      onUpdated(updated);
      setEditingSkill(null);
      showToast({ variant: 'success', message: 'Skill updated.' });
    } catch (error) {
      const normalized = extractApiError(error);
      setEditError(normalized.fieldErrors.name?.[0] ?? normalized.message);
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleDelete(item: CandidateSkillItem) {
    setDeletingId(item.id);
    setSectionError(null);
    try {
      const updated = await candidateProfileService.deleteSkill(item.id);
      onUpdated(updated);
      showToast({ variant: 'success', message: `Removed "${item.name}".` });
    } catch (error) {
      setSectionError(extractApiError(error).message);
    } finally {
      setDeletingId(null);
    }
  }

  const visibleSkills =
    activeFilter === 'all'
      ? skillItems
      : skillItems.filter((item) => item.category === activeFilter);

  const presentCategories = CATEGORY_OPTIONS.filter((opt) =>
    skillItems.some((item) => item.category === opt.value),
  );

  return (
    <>
      <Card className="space-y-5">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Skills</h2>
            <p className="text-xs text-slate-600">
              Categorize your technical stack, tools, languages, and domain
              strengths.
            </p>
          </div>
          <Badge variant="neutral">
            <span className="tabular-nums">{skillItems.length} / 50 Skills</span>
          </Badge>
        </div>

        <form
          onSubmit={(e) => void handleAddSubmit(e)}
          noValidate
          className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-start"
        >
          <div className="sm:col-span-6">
            <Input
              label="Skill name"
              name="skillName"
              placeholder="e.g. TypeScript, Docker, SQL"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (addError) {
                  setAddError(null);
                }
              }}
              error={addError ?? undefined}
            />
          </div>

          <div className="sm:col-span-4">
            <Select
              label="Category"
              name="skillCategory"
              options={CATEGORY_OPTIONS}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as SkillCategory)}
            />
          </div>

          <div className="sm:col-span-2 sm:pt-6">
            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isAdding}
            >
              Add Skill
            </Button>
          </div>
        </form>

        {sectionError && <Alert variant="error">{sectionError}</Alert>}

        {skillItems.length === 0 ? (
          <EmptyState
            title="No skills added yet"
            description="Add technical skills, tools, or languages using the form above to highlight your strengths."
          />
        ) : (
          <div className="space-y-4">
            {presentCategories.length > 1 && (
              <div
                role="group"
                aria-label="Filter skills by category"
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  aria-pressed={activeFilter === 'all'}
                  onClick={() => setActiveFilter('all')}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    activeFilter === 'all'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  All ({skillItems.length})
                </button>
                {presentCategories.map((opt) => {
                  const cat = opt.value as SkillCategory;
                  const count = skillItems.filter((s) => s.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={activeFilter === cat}
                      onClick={() => setActiveFilter(cat)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        activeFilter === cat
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Saved skills">
              {visibleSkills.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {CATEGORY_LABELS[item.category]}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => openEditModal(item)}
                      className="rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(editingSkill)}
        onClose={() => {
          if (!isUpdating) {
            setEditingSkill(null);
          }
        }}
        title="Edit Skill"
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingSkill(null)}
              disabled={isUpdating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-skill-form"
              variant="primary"
              size="sm"
              isLoading={isUpdating}
            >
              Save Skill
            </Button>
          </>
        }
      >
        <form
          id="edit-skill-form"
          onSubmit={(e) => void handleEditSubmit(e)}
          noValidate
          className="space-y-4"
        >
          {editError && <Alert variant="error">{editError}</Alert>}

          <Input
            label="Skill name"
            name="editSkillName"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
          />

          <Select
            label="Category"
            name="editSkillCategory"
            options={CATEGORY_OPTIONS}
            value={editCategory}
            onChange={(e) => setEditCategory(e.target.value as SkillCategory)}
          />
        </form>
      </Modal>
    </>
  );
}
