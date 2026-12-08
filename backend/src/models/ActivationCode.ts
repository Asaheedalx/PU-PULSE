import mongoose, { Document, Schema, Types } from 'mongoose';
import { ROLES, UserRole } from '../constants/roles';

export interface IActivationCode extends Document {
  _id: Types.ObjectId;
  codeHash: string;
  codeHint: string; // Masked preview e.g. "PU-9F2A-****" for admin/supervisor audit
  puId: string;
  wardCode: string;
  role: UserRole;
  agentLabel?: string;
  createdBy: Types.ObjectId;
  expiresAt: Date;
  usedAt?: Date | null;
  boundDeviceId?: string | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const activationCodeSchema = new Schema<IActivationCode>(
  {
    codeHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    codeHint: {
      type: String,
      required: true,
    },
    puId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    wardCode: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: [ROLES.POLLING_AGENT],
      default: ROLES.POLLING_AGENT,
      required: true,
    },
    agentLabel: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    usedAt: {
      type: Date,
      default: null,
      index: true,
    },
    boundDeviceId: {
      type: String,
      trim: true,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.codeHash;
        return ret;
      },
    },
  }
);

export const ActivationCode = mongoose.model<IActivationCode>('ActivationCode', activationCodeSchema);

