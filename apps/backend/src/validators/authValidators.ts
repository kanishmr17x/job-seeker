import { z } from 'zod';

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;

export function isHttpOrHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const registerSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Full name is required.' })
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name cannot exceed 100 characters.'),
    email: z
      .string({ required_error: 'Email is required.' })
      .trim()
      .toLowerCase()
      .email('Invalid email address format.')
      .max(254, 'Email cannot exceed 254 characters.'),
    password: z
      .string({ required_error: 'Password is required.' })
      .min(8, 'Password must be at least 8 characters long.')
      .max(72, 'Password cannot exceed 72 characters.')
      .regex(
        passwordRegex,
        'Password must contain at least one uppercase letter, one lowercase letter, and one number.',
      ),
    role: z.enum(['job_seeker', 'recruiter'], {
      errorMap: () => ({
        message: 'Role must be either job_seeker or recruiter.',
      }),
    }),
    companyName: z
      .string()
      .trim()
      .min(2, 'Company name must be at least 2 characters.')
      .max(120, 'Company name cannot exceed 120 characters.')
      .optional(),
    companyWebsite: z
      .string()
      .trim()
      .url('Company website must be a valid URL.')
      .refine(isHttpOrHttpsUrl, {
        message: 'Company website must use http:// or https://.',
      })
      .optional()
      .or(z.literal('')),
    designation: z
      .string()
      .trim()
      .max(100, 'Designation cannot exceed 100 characters.')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'recruiter') {
      if (!data.companyName || data.companyName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['companyName'],
          message: 'Company name is required for recruiter registration.',
        });
      }
    }
  });

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .email('Invalid email address format.'),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(1, 'Password is required.')
    .max(72, 'Password cannot exceed 72 characters.'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
