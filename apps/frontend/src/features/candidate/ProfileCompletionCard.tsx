import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import type { ProfileCompletionSummary } from '../../types/profile';

interface ProfileCompletionCardProps {
  completion: ProfileCompletionSummary;
}

export function ProfileCompletionCard({
  completion,
}: ProfileCompletionCardProps) {
  const { percentage, completedSections, missingSections } = completion;
  const isComplete = percentage >= 100;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Profile Completion
          </h2>
          <p className="text-xs text-slate-600">
            Calculated live from your saved profile records.
          </p>
        </div>
        <Badge variant={isComplete ? 'success' : 'indigo'}>
          <span className="tabular-nums">{percentage}% Complete</span>
        </Badge>
      </div>

      <div
        role="progressbar"
        aria-label="Profile completion"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full transition-all motion-reduce:transition-none ${
            isComplete ? 'bg-emerald-600' : 'bg-indigo-600'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 pt-1 text-xs sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="font-semibold text-slate-700">
            Completed ({completedSections.length})
          </p>
          {completedSections.length === 0 ? (
            <p className="text-slate-500">No sections completed yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {completedSections.map((section) => (
                <Badge key={section} variant="success">
                  {section}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="font-semibold text-slate-700">
            Remaining ({missingSections.length})
          </p>
          {missingSections.length === 0 ? (
            <p className="text-emerald-700 font-medium">
              All currently supported profile sections are complete.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {missingSections.map((section) => (
                <Badge key={section} variant="neutral">
                  {section}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
