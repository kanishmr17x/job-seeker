import { z } from 'zod';
import { isHttpOrHttpsUrl } from './authValidators';

function optionalHttpUrlSchema(fieldLabel: string) {
  return z
    .string()
    .trim()
    .max(500, `${fieldLabel} cannot exceed 500 characters.`)
    .refine((val) => val === '' || isHttpOrHttpsUrl(val), {
      message: `${fieldLabel} must be a valid URL starting with http:// or https://.`,
    })
    .optional()
    .transform((val) => (val === '' ? undefined : val));
}

function optionalTrimmedText(
  fieldLabel: string,
  minLen: number,
  maxLen: number,
) {
  return z
    .string()
    .trim()
    .max(maxLen, `${fieldLabel} cannot exceed ${maxLen} characters.`)
    .refine((val) => val === '' || val.length >= minLen, {
      message: `${fieldLabel} must be at least ${minLen} characters when provided.`,
    })
    .optional()
    .transform((val) => (val === '' ? undefined : val));
}

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(20, 'Phone number cannot exceed 20 characters.')
  .refine(
    (val) => val === '' || /^\+?[0-9\s\-().]{7,20}$/.test(val),
    'Please enter a valid phone number (7–20 digits and separators).',
  )
  .optional()
  .transform((val) => (val === '' ? undefined : val));

const stringTagListSchema = (label: string) =>
  z
    .array(
      z
        .string()
        .trim()
        .min(1, `${label} entries cannot be empty.`)
        .max(80, `${label} entries cannot exceed 80 characters.`),
    )
    .max(10, `You can specify at most 10 ${label.toLowerCase()}.`)
    .optional()
    .transform((items) => {
      if (!items) {
        return undefined;
      }
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const item of items) {
        const key = item.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(item);
        }
      }
      return unique;
    });

export const upsertCandidateProfileSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required.' })
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name cannot exceed 100 characters.')
    .optional(),
  profilePhotoUrl: optionalHttpUrlSchema('Profile photo URL'),
  phoneNumber: optionalPhoneSchema,
  location: z
    .object({
      city: optionalTrimmedText('City', 2, 100),
      state: optionalTrimmedText('State', 2, 100),
      country: optionalTrimmedText('Country', 2, 100),
    })
    .optional(),
  headline: optionalTrimmedText('Professional headline', 2, 150),
  bio: optionalTrimmedText('Career objective', 10, 2000),
  socialLinks: z
    .object({
      linkedin: optionalHttpUrlSchema('LinkedIn URL'),
      github: optionalHttpUrlSchema('GitHub URL'),
      portfolio: optionalHttpUrlSchema('Portfolio URL'),
    })
    .optional(),
  preferredRoles: stringTagListSchema('Preferred roles'),
  preferredEmploymentTypes: z
    .array(z.enum(['internship', 'job']))
    .max(2)
    .optional()
    .transform((items) => (items ? Array.from(new Set(items)) : undefined)),
  preferredLocations: stringTagListSchema('Preferred locations'),
});

export type UpsertCandidateProfileInput = z.infer<
  typeof upsertCandidateProfileSchema
>;

const MAX_EDU_YEAR = new Date().getFullYear() + 10;

export const educationIdParamsSchema = z.object({
  educationId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid education record identifier.'),
});

export const upsertEducationSchema = z
  .object({
    institution: z
      .string({ required_error: 'Institution name is required.' })
      .trim()
      .min(2, 'Institution name must be at least 2 characters.')
      .max(150, 'Institution name cannot exceed 150 characters.'),
    degree: z
      .string({ required_error: 'Degree is required.' })
      .trim()
      .min(2, 'Degree must be at least 2 characters.')
      .max(100, 'Degree cannot exceed 100 characters.'),
    fieldOfStudy: z
      .string({ required_error: 'Field of study is required.' })
      .trim()
      .min(2, 'Field of study must be at least 2 characters.')
      .max(100, 'Field of study cannot exceed 100 characters.'),
    startYear: z.coerce
      .number({ invalid_type_error: 'Start year must be a valid year.' })
      .int('Start year must be a whole number.')
      .min(1950, 'Start year must be 1950 or later.')
      .max(MAX_EDU_YEAR, `Start year cannot exceed ${MAX_EDU_YEAR}.`),
    endYear: z
      .union([
        z.literal(''),
        z.null(),
        z.coerce
          .number({ invalid_type_error: 'End year must be a valid year.' })
          .int('End year must be a whole number.')
          .min(1950, 'End year must be 1950 or later.')
          .max(MAX_EDU_YEAR, `End year cannot exceed ${MAX_EDU_YEAR}.`),
      ])
      .optional()
      .transform((val) => (val === '' || val === undefined ? null : val)),
    isCurrent: z.boolean().optional().default(false),
    grade: optionalTrimmedText('Grade / CGPA', 1, 30),
  })
  .superRefine((data, ctx) => {
    if (data.endYear !== null && data.endYear < data.startYear) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endYear'],
        message: 'End year cannot be earlier than start year.',
      });
    }
  });

export type UpsertEducationInput = z.infer<typeof upsertEducationSchema>;

export const SKILL_CATEGORIES = [
  'technical',
  'tools',
  'soft_skills',
  'languages',
  'domain',
  'other',
] as const;

export const skillIdParamsSchema = z.object({
  skillId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid skill record identifier.'),
});

export const upsertSkillSchema = z.object({
  name: z
    .string({ required_error: 'Skill name is required.' })
    .trim()
    .min(1, 'Skill name is required.')
    .max(60, 'Skill name cannot exceed 60 characters.'),
  category: z.enum(SKILL_CATEGORIES).default('technical'),
});

export type UpsertSkillInput = z.infer<typeof upsertSkillSchema>;
