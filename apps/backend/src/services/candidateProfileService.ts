import {
  CandidateProfile,
  type CandidateProfileDocument,
  type EmploymentTypePreference,
  type ICandidateEducation,
  type ICandidateLocation,
  type ICandidateSkillItem,
  type ICandidateSocialLinks,
  type SkillCategory,
} from '../models/CandidateProfile';
import { User, type UserDocument } from '../models/User';
import { AppError } from '../utils/AppError';
import { sanitizeUser, type SafeUser } from './authService';
import type {
  UpsertCandidateProfileInput,
  UpsertEducationInput,
  UpsertSkillInput,
} from '../validators/candidateProfileValidators';

const MAX_EDUCATION_ENTRIES = 20;
const MAX_SKILL_ENTRIES = 50;

export interface ProfileCompletionSummary {
  percentage: number;
  completedSections: string[];
  missingSections: string[];
}

export interface CandidateEducationDTO {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear: number | null;
  isCurrent: boolean;
  grade?: string;
}

export interface CandidateSkillItemDTO {
  id: string;
  name: string;
  category: SkillCategory;
}

export interface CandidateProfileDTO {
  id: string;
  userId: string;
  headline?: string;
  bio?: string;
  profilePhotoUrl?: string;
  phoneNumber?: string;
  location?: ICandidateLocation;
  socialLinks?: ICandidateSocialLinks;
  preferredRoles: string[];
  preferredEmploymentTypes: EmploymentTypePreference[];
  preferredLocations: string[];
  education: CandidateEducationDTO[];
  skills: string[];
  skillItems: CandidateSkillItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface CandidateProfileResponseData {
  user: SafeUser;
  hasProfile: boolean;
  profile: CandidateProfileDTO | null;
  completion: ProfileCompletionSummary;
}

function serializeEducation(entry: ICandidateEducation): CandidateEducationDTO {
  return {
    id: entry._id.toString(),
    institution: entry.institution,
    degree: entry.degree,
    fieldOfStudy: entry.fieldOfStudy,
    startYear: entry.startYear,
    endYear: entry.endYear ?? null,
    isCurrent: Boolean(entry.isCurrent),
    grade: entry.grade || undefined,
  };
}

function serializeSkillItem(item: ICandidateSkillItem): CandidateSkillItemDTO {
  return {
    id: item._id.toString(),
    name: item.name,
    category: item.category,
  };
}

function sortEducationEntries(
  entries: CandidateEducationDTO[],
): CandidateEducationDTO[] {
  return [...entries].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) {
      return a.isCurrent ? -1 : 1;
    }
    const endA = a.endYear ?? 9999;
    const endB = b.endYear ?? 9999;
    if (endA !== endB) {
      return endB - endA;
    }
    return b.startYear - a.startYear;
  });
}

function syncNormalizedSkills(profile: CandidateProfileDocument): void {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of profile.skillItems) {
    const lower = item.name.trim().toLowerCase();
    if (lower && !seen.has(lower)) {
      seen.add(lower);
      normalized.push(lower);
    }
  }
  profile.skills = normalized;
}

function serializeCandidateProfile(
  doc: CandidateProfileDocument,
): CandidateProfileDTO {
  const hasLocation =
    doc.location &&
    (doc.location.city || doc.location.state || doc.location.country);

  const hasSocialLinks =
    doc.socialLinks &&
    (doc.socialLinks.linkedin ||
      doc.socialLinks.github ||
      doc.socialLinks.portfolio);

  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    headline: doc.headline || undefined,
    bio: doc.bio || undefined,
    profilePhotoUrl: doc.profilePhotoUrl || undefined,
    phoneNumber: doc.phoneNumber || undefined,
    location: hasLocation
      ? {
          city: doc.location?.city || undefined,
          state: doc.location?.state || undefined,
          country: doc.location?.country || undefined,
        }
      : undefined,
    socialLinks: hasSocialLinks
      ? {
          linkedin: doc.socialLinks?.linkedin || undefined,
          github: doc.socialLinks?.github || undefined,
          portfolio: doc.socialLinks?.portfolio || undefined,
        }
      : undefined,
    preferredRoles: doc.preferredRoles ?? [],
    preferredEmploymentTypes: doc.preferredEmploymentTypes ?? [],
    preferredLocations: doc.preferredLocations ?? [],
    education: sortEducationEntries(
      (doc.education ?? []).map(serializeEducation),
    ),
    skills: doc.skills ?? [],
    skillItems: (doc.skillItems ?? []).map(serializeSkillItem),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function calculateProfileCompletion(
  user: UserDocument,
  profile: CandidateProfileDocument | null,
): ProfileCompletionSummary {
  const checks: Array<{ label: string; weight: number; done: boolean }> = [
    {
      label: 'Full name',
      weight: 10,
      done: user.fullName.trim().length >= 2,
    },
    {
      label: 'Professional headline',
      weight: 15,
      done: Boolean(profile?.headline && profile.headline.trim().length > 0),
    },
    {
      label: 'Career objective',
      weight: 15,
      done: Boolean(profile?.bio && profile.bio.trim().length > 0),
    },
    {
      label: 'Phone & location',
      weight: 10,
      done: Boolean(
        profile?.phoneNumber?.trim() &&
          (profile?.location?.city?.trim() ||
            profile?.location?.country?.trim()),
      ),
    },
    {
      label: 'Online profiles',
      weight: 10,
      done: Boolean(
        profile?.socialLinks?.linkedin ||
          profile?.socialLinks?.github ||
          profile?.socialLinks?.portfolio,
      ),
    },
    {
      label: 'Career preferences',
      weight: 10,
      done: Boolean(
        (profile?.preferredRoles?.length ?? 0) > 0 ||
          (profile?.preferredEmploymentTypes?.length ?? 0) > 0 ||
          (profile?.preferredLocations?.length ?? 0) > 0,
      ),
    },
    {
      label: 'Education',
      weight: 15,
      done: Boolean((profile?.education?.length ?? 0) > 0),
    },
    {
      label: 'Skills',
      weight: 15,
      done: Boolean(
        (profile?.skillItems?.length ?? 0) > 0 ||
          (profile?.skills?.length ?? 0) > 0,
      ),
    },
  ];

  let percentage = 0;
  const completedSections: string[] = [];
  const missingSections: string[] = [];

  for (const item of checks) {
    if (item.done) {
      percentage += item.weight;
      completedSections.push(item.label);
    } else {
      missingSections.push(item.label);
    }
  }

  return {
    percentage,
    completedSections,
    missingSections,
  };
}

async function loadCandidateUserOrThrow(userId: string): Promise<UserDocument> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
  }
  return user;
}

function buildResponseData(
  user: UserDocument,
  profile: CandidateProfileDocument | null,
): CandidateProfileResponseData {
  return {
    user: sanitizeUser(user),
    hasProfile: profile !== null,
    profile: profile ? serializeCandidateProfile(profile) : null,
    completion: calculateProfileCompletion(user, profile),
  };
}

export async function getCandidateProfile(
  userId: string,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const profile = await CandidateProfile.findOne({ userId: user._id });

  return buildResponseData(user, profile);
}

export async function upsertCandidateProfile(
  userId: string,
  input: UpsertCandidateProfileInput,
): Promise<{
  created: boolean;
  data: CandidateProfileResponseData;
}> {
  const user = await loadCandidateUserOrThrow(userId);

  if (input.fullName !== undefined) {
    user.fullName = input.fullName;
    await user.save();
  }

  const existingProfile = await CandidateProfile.findOne({ userId: user._id });
  const created = existingProfile === null;

  const profile =
    existingProfile ??
    new CandidateProfile({
      userId: user._id,
    });

  // Explicit allowlisted field assignment (prevents mass assignment of userId or internal metadata)
  if ('headline' in input) {
    profile.headline = input.headline;
  }
  if ('bio' in input) {
    profile.bio = input.bio;
  }
  if ('profilePhotoUrl' in input) {
    profile.profilePhotoUrl = input.profilePhotoUrl;
  }
  if ('phoneNumber' in input) {
    profile.phoneNumber = input.phoneNumber;
  }
  if (input.location !== undefined) {
    profile.location = {
      city: input.location.city,
      state: input.location.state,
      country: input.location.country,
    };
  }
  if (input.socialLinks !== undefined) {
    profile.socialLinks = {
      linkedin: input.socialLinks.linkedin,
      github: input.socialLinks.github,
      portfolio: input.socialLinks.portfolio,
    };
  }
  if (input.preferredRoles !== undefined) {
    profile.preferredRoles = input.preferredRoles;
  }
  if (input.preferredEmploymentTypes !== undefined) {
    profile.preferredEmploymentTypes = input.preferredEmploymentTypes;
  }
  if (input.preferredLocations !== undefined) {
    profile.preferredLocations = input.preferredLocations;
  }

  await profile.save();

  return {
    created,
    data: buildResponseData(user, profile),
  };
}

export async function addCandidateEducation(
  userId: string,
  input: UpsertEducationInput,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const existingProfile = await CandidateProfile.findOne({ userId: user._id });
  const profile =
    existingProfile ??
    new CandidateProfile({
      userId: user._id,
    });

  if (profile.education.length >= MAX_EDUCATION_ENTRIES) {
    throw new AppError(
      `You can add at most ${MAX_EDUCATION_ENTRIES} education entries.`,
      400,
      'EDUCATION_LIMIT_EXCEEDED',
    );
  }

  profile.education.push({
    institution: input.institution,
    degree: input.degree,
    fieldOfStudy: input.fieldOfStudy,
    startYear: input.startYear,
    endYear: input.endYear ?? null,
    isCurrent: input.isCurrent,
    grade: input.grade,
  });

  await profile.save();
  return buildResponseData(user, profile);
}

export async function updateCandidateEducation(
  userId: string,
  educationId: string,
  input: UpsertEducationInput,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const profile = await CandidateProfile.findOne({ userId: user._id });

  if (!profile) {
    throw new AppError('Education record not found.', 404, 'EDUCATION_NOT_FOUND');
  }

  const entry = profile.education.id(educationId);
  if (!entry) {
    throw new AppError('Education record not found.', 404, 'EDUCATION_NOT_FOUND');
  }

  entry.institution = input.institution;
  entry.degree = input.degree;
  entry.fieldOfStudy = input.fieldOfStudy;
  entry.startYear = input.startYear;
  entry.endYear = input.endYear ?? null;
  entry.isCurrent = input.isCurrent;
  entry.grade = input.grade;

  await profile.save();
  return buildResponseData(user, profile);
}

export async function deleteCandidateEducation(
  userId: string,
  educationId: string,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const profile = await CandidateProfile.findOne({ userId: user._id });

  if (!profile) {
    throw new AppError('Education record not found.', 404, 'EDUCATION_NOT_FOUND');
  }

  const entry = profile.education.id(educationId);
  if (!entry) {
    throw new AppError('Education record not found.', 404, 'EDUCATION_NOT_FOUND');
  }

  entry.deleteOne();
  await profile.save();
  return buildResponseData(user, profile);
}

export async function addCandidateSkill(
  userId: string,
  input: UpsertSkillInput,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const existingProfile = await CandidateProfile.findOne({ userId: user._id });
  const profile =
    existingProfile ??
    new CandidateProfile({
      userId: user._id,
    });

  if (profile.skillItems.length >= MAX_SKILL_ENTRIES) {
    throw new AppError(
      `You can add at most ${MAX_SKILL_ENTRIES} skills.`,
      400,
      'SKILLS_LIMIT_EXCEEDED',
    );
  }

  const normalizedName = input.name.trim().toLowerCase();
  const duplicate = profile.skillItems.some(
    (item) => item.name.trim().toLowerCase() === normalizedName,
  );
  if (duplicate) {
    throw new AppError(
      'This skill is already listed on your profile.',
      409,
      'SKILL_ALREADY_EXISTS',
    );
  }

  profile.skillItems.push({
    name: input.name.trim(),
    category: input.category,
  });
  syncNormalizedSkills(profile);

  await profile.save();
  return buildResponseData(user, profile);
}

export async function updateCandidateSkill(
  userId: string,
  skillId: string,
  input: UpsertSkillInput,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const profile = await CandidateProfile.findOne({ userId: user._id });

  if (!profile) {
    throw new AppError('Skill not found.', 404, 'SKILL_NOT_FOUND');
  }

  const item = profile.skillItems.id(skillId);
  if (!item) {
    throw new AppError('Skill not found.', 404, 'SKILL_NOT_FOUND');
  }

  const normalizedName = input.name.trim().toLowerCase();
  const collision = profile.skillItems.some(
    (other) =>
      other._id.toString() !== skillId &&
      other.name.trim().toLowerCase() === normalizedName,
  );
  if (collision) {
    throw new AppError(
      'Another entry with this skill name already exists.',
      409,
      'SKILL_ALREADY_EXISTS',
    );
  }

  item.name = input.name.trim();
  item.category = input.category;
  syncNormalizedSkills(profile);

  await profile.save();
  return buildResponseData(user, profile);
}

export async function deleteCandidateSkill(
  userId: string,
  skillId: string,
): Promise<CandidateProfileResponseData> {
  const user = await loadCandidateUserOrThrow(userId);
  const profile = await CandidateProfile.findOne({ userId: user._id });

  if (!profile) {
    throw new AppError('Skill not found.', 404, 'SKILL_NOT_FOUND');
  }

  const item = profile.skillItems.id(skillId);
  if (!item) {
    throw new AppError('Skill not found.', 404, 'SKILL_NOT_FOUND');
  }

  item.deleteOne();
  syncNormalizedSkills(profile);

  await profile.save();
  return buildResponseData(user, profile);
}
