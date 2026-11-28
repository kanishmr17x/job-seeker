import { useCallback, useEffect, useState } from 'react';
import { ErrorState } from '../components/shared/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EducationSection } from '../features/candidate/EducationSection';
import { ProfileCompletionCard } from '../features/candidate/ProfileCompletionCard';
import { ProfileInfoSection } from '../features/candidate/ProfileInfoSection';
import { SkillsSection } from '../features/candidate/SkillsSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { candidateProfileService } from '../services/candidateProfileService';
import type { CandidateProfileData } from '../types/profile';
import { extractApiError } from '../utils/apiError';

export function CandidateProfilePage() {
  useDocumentTitle('Student Profile');
  const [data, setData] = useState<CandidateProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const profileData = await candidateProfileService.getMyProfile();
      setData(profileData);
    } catch (error) {
      setLoadError(extractApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Student Profile
        </h1>
        <p className="text-sm text-slate-600">
          Maintain your career profile, links, and role preferences.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading student profile">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : loadError ? (
        <ErrorState
          title="Unable to load student profile"
          message={loadError}
          onRetry={() => void loadProfile()}
        />
      ) : data ? (
        <>
          <ProfileCompletionCard completion={data.completion} />
          <ProfileInfoSection data={data} onUpdated={setData} />
          <EducationSection data={data} onUpdated={setData} />
          <SkillsSection data={data} onUpdated={setData} />
        </>
      ) : null}
    </div>
  );
}
