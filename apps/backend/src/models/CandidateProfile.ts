import { Schema, model, type Document, type Types } from 'mongoose';

export type EmploymentTypePreference = 'internship' | 'job';

export type SkillCategory =
  | 'technical'
  | 'tools'
  | 'soft_skills'
  | 'languages'
  | 'domain'
  | 'other';

export interface ICandidateLocation {
  city?: string;
  state?: string;
  country?: string;
}

export interface ICandidateSocialLinks {
  linkedin?: string;
  github?: string;
  portfolio?: string;
}

export interface ICandidateEducation {
  _id: Types.ObjectId;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number;
  endYear?: number | null;
  isCurrent: boolean;
  grade?: string;
}

export interface ICandidateSkillItem {
  _id: Types.ObjectId;
  name: string;
  category: SkillCategory;
}

export interface ICandidateProfile {
  userId: Types.ObjectId;
  headline?: string;
  bio?: string;
  profilePhotoUrl?: string;
  phoneNumber?: string;
  location?: ICandidateLocation;
  socialLinks?: ICandidateSocialLinks;
  preferredRoles: string[];
  preferredEmploymentTypes: EmploymentTypePreference[];
  preferredLocations: string[];
  education: Types.DocumentArray<ICandidateEducation>;
  skills: string[];
  skillItems: Types.DocumentArray<ICandidateSkillItem>;
  createdAt: Date;
  updatedAt: Date;
}

export type CandidateProfileDocument = Document<
  Types.ObjectId,
  unknown,
  ICandidateProfile
> &
  ICandidateProfile;

const candidateLocationSchema = new Schema<ICandidateLocation>(
  {
    city: { type: String, trim: true, maxlength: 100 },
    state: { type: String, trim: true, maxlength: 100 },
    country: { type: String, trim: true, maxlength: 100 },
  },
  { _id: false },
);

const candidateSocialLinksSchema = new Schema<ICandidateSocialLinks>(
  {
    linkedin: { type: String, trim: true, maxlength: 254 },
    github: { type: String, trim: true, maxlength: 254 },
    portfolio: { type: String, trim: true, maxlength: 254 },
  },
  { _id: false },
);

const candidateEducationSchema = new Schema<ICandidateEducation>(
  {
    institution: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    degree: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    fieldOfStudy: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    startYear: {
      type: Number,
      required: true,
      min: 1950,
      max: 2100,
    },
    endYear: {
      type: Number,
      min: 1950,
      max: 2100,
      default: null,
    },
    isCurrent: {
      type: Boolean,
      required: true,
      default: false,
    },
    grade: {
      type: String,
      trim: true,
      maxlength: 30,
    },
  },
  { _id: true },
);

const candidateSkillItemSchema = new Schema<ICandidateSkillItem>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    category: {
      type: String,
      required: true,
      enum: ['technical', 'tools', 'soft_skills', 'languages', 'domain', 'other'],
      default: 'technical',
    },
  },
  { _id: true },
);

const candidateProfileSchema = new Schema<ICandidateProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    headline: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    profilePhotoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    phoneNumber: {
      type: String,
      trim: true,
      maxlength: 20,
    },
    location: {
      type: candidateLocationSchema,
      default: undefined,
    },
    socialLinks: {
      type: candidateSocialLinksSchema,
      default: undefined,
    },
    preferredRoles: {
      type: [String],
      default: [],
    },
    preferredEmploymentTypes: {
      type: [String],
      enum: ['internship', 'job'],
      default: [],
    },
    preferredLocations: {
      type: [String],
      default: [],
    },
    education: {
      type: [candidateEducationSchema],
      default: [],
    },
    skills: {
      type: [String],
      default: [],
      index: true,
    },
    skillItems: {
      type: [candidateSkillItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

candidateProfileSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const json = {
      ...ret,
      id: ret._id ? (ret._id as { toString(): string }).toString() : undefined,
      userId: ret.userId
        ? (ret.userId as { toString(): string }).toString()
        : undefined,
    };
    delete (json as Record<string, unknown>)._id;
    delete (json as Record<string, unknown>).__v;
    return json;
  },
});

export const CandidateProfile = model<ICandidateProfile>(
  'CandidateProfile',
  candidateProfileSchema,
);
