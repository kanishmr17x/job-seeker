import type { AuthUser } from './auth';

export type EmploymentTypePreference = 'internship' | 'job';

export interface CandidateLocation {
  city?: string;
  state?: string;
  country?: string;
}

export interface CandidateSocialLinks {
  linkedin?: string;
  github?: string;
  portfolio?: string;
}

export interface CandidateEducation {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  grade?: string;
}

export interface UpsertEducationPayload {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  grade?: string;
}

export type SkillCategory =
  | 'technical'
  | 'tools'
  | 'soft_skills'
  | 'languages'
  | 'domain'
  | 'other';

export interface CandidateSkillItem {
  id: string;
  name: string;
  category: SkillCategory;
}

export interface UpsertSkillPayload {
  name: string;
  category: SkillCategory;
}

export interface CandidateProfile {
  id: string;
  userId: string;
  headline?: string;
  bio?: string;
  profilePhotoUrl?: string;
  phoneNumber?: string;
  location?: CandidateLocation;
  socialLinks?: CandidateSocialLinks;
  preferredRoles: string[];
  preferredEmploymentTypes: EmploymentTypePreference[];
  preferredLocations: string[];
  education: CandidateEducation[];
  skills: string[];
  skillItems: CandidateSkillItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfileCompletionSummary {
  percentage: number;
  completedSections: string[];
  missingSections: string[];
}

export interface CandidateProfileData {
  user: AuthUser;
  hasProfile: boolean;
  profile: CandidateProfile | null;
  completion: ProfileCompletionSummary;
}

export interface UpsertCandidateProfilePayload {
  fullName?: string;
  profilePhotoUrl?: string;
  phoneNumber?: string;
  location?: CandidateLocation;
  headline?: string;
  bio?: string;
  socialLinks?: CandidateSocialLinks;
  preferredRoles?: string[];
  preferredEmploymentTypes?: EmploymentTypePreference[];
  preferredLocations?: string[];
}
