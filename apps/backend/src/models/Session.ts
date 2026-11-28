import { Schema, model, type Document, type Types } from 'mongoose';

export type SessionStatus = 'active' | 'rotated' | 'revoked';
export type RevokeReason =
  | 'logout'
  | 'logout_all'
  | 'expired'
  | 'reuse_detected'
  | 'admin_action'
  | 'account_suspended'
  | 'password_changed'
  | null;

export interface ISession {
  userId: Types.ObjectId;
  familyId: string;
  parentSessionId?: Types.ObjectId | null;
  tokenHash: string;
  status: SessionStatus;
  usedAt?: Date | null;
  revokedAt?: Date | null;
  revokedReason?: RevokeReason;
  userAgent: string;
  ipAddress: string;
  familyCreatedAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type SessionDocument = Document<Types.ObjectId, unknown, ISession> &
  ISession;

const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    familyId: {
      type: String,
      required: true,
    },
    parentSessionId: {
      type: Schema.Types.ObjectId,
      ref: 'Session',
      default: null,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ['active', 'rotated', 'revoked'],
      default: 'active',
    },
    usedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      enum: [
        'logout',
        'logout_all',
        'expired',
        'reuse_detected',
        'admin_action',
        'account_suspended',
        'password_changed',
        null,
      ],
      default: null,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 512,
    },
    ipAddress: {
      type: String,
      default: '',
      maxlength: 64,
    },
    familyCreatedAt: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  {
    timestamps: true,
  },
);

sessionSchema.index({ userId: 1, status: 1 });
sessionSchema.index({ familyId: 1, status: 1 });

export const Session = model<ISession>('Session', sessionSchema);
