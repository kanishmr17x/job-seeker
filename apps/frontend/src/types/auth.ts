export type UserRole = 'job_seeker' | 'recruiter' | 'admin';
export type UserAccountStatus = 'active' | 'suspended' | 'disabled';
export type RecruiterStatus = 'pending' | 'approved' | 'rejected';

export interface RecruiterProfile {
  companyName: string;
  companyWebsite?: string;
  designation?: string;
}

export interface RecruiterApproval {
  reviewedAt?: string | null;
  rejectionReason?: string | null;
}

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  accountStatus: UserAccountStatus;
  recruiterStatus: RecruiterStatus | null;
  recruiterProfile?: RecruiterProfile;
  recruiterApproval?: RecruiterApproval;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionData {
  user: AuthUser;
  accessToken: string;
}

export interface RegisterJobSeekerPayload {
  fullName: string;
  email: string;
  password: string;
  role: 'job_seeker';
}

export interface RegisterRecruiterPayload {
  fullName: string;
  email: string;
  password: string;
  role: 'recruiter';
  companyName: string;
  companyWebsite?: string;
  designation?: string;
}

export type RegisterPayload =
  | RegisterJobSeekerPayload
  | RegisterRecruiterPayload;

export interface LoginPayload {
  email: string;
  password: string;
}
