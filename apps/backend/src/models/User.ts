import { Schema, model, type Document, type Types } from 'mongoose';

export type UserRole = 'job_seeker' | 'recruiter' | 'admin';
export type UserAccountStatus = 'active' | 'suspended' | 'disabled';
export type RecruiterStatus = 'pending' | 'approved' | 'rejected';

export interface IRecruiterProfile {
  companyName: string;
  companyWebsite?: string;
  designation?: string;
}

export interface IRecruiterApproval {
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
}

export interface IUser {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: UserAccountStatus;
  recruiterStatus: RecruiterStatus | null;
  recruiterProfile?: IRecruiterProfile;
  recruiterApproval?: IRecruiterApproval;
  tokenVersion: number;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = Document<Types.ObjectId, unknown, IUser> & IUser;

const recruiterProfileSchema = new Schema<IRecruiterProfile>(
  {
    companyName: {
      type: String,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    companyWebsite: {
      type: String,
      trim: true,
      maxlength: 254,
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 100,
    },
  },
  { _id: false },
);

const recruiterApprovalSchema = new Schema<IRecruiterApproval>(
  {
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address format'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ['job_seeker', 'recruiter', 'admin'],
      default: 'job_seeker',
    },
    accountStatus: {
      type: String,
      required: true,
      enum: ['active', 'suspended', 'disabled'],
      default: 'active',
      index: true,
    },
    recruiterStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', null],
      default: function (this: IUser) {
        return this.role === 'recruiter' ? 'pending' : null;
      },
    },
    recruiterProfile: {
      type: recruiterProfileSchema,
      default: undefined,
    },
    recruiterApproval: {
      type: recruiterApprovalSchema,
      default: undefined,
    },
    tokenVersion: {
      type: Number,
      required: true,
      default: 0,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const json = { ...ret, id: ret._id ? (ret._id as { toString(): string }).toString() : undefined };
    delete (json as Record<string, unknown>)._id;
    delete (json as Record<string, unknown>).__v;
    delete (json as Record<string, unknown>).passwordHash;
    delete (json as Record<string, unknown>).tokenVersion;
    return json;
  },
});

userSchema.index({ role: 1, recruiterStatus: 1, createdAt: -1 });

export const User = model<IUser>('User', userSchema);
