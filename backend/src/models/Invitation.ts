import mongoose, { Document, Schema, Types } from 'mongoose';
import { ALL_ROLES, UserRole } from '../constants/roles';

export interface IInvitation extends Document {
  _id: Types.ObjectId;
  email: string;
  fullName?: string;
  role: UserRole;
  wardCode?: string;
  assignedPuId?: string;
  tokenHash: string;
  invitedBy: Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<IInvitation>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    fullName: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    role: {
      type: String,
      enum: ALL_ROLES,
      required: true,
    },
    wardCode: {
      type: String,
      trim: true,
    },
    assignedPuId: {
      type: String,
      trim: true,
      uppercase: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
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
        delete ret.tokenHash;
        return ret;
      },
    },
  }
);

export const Invitation = mongoose.model<IInvitation>('Invitation', invitationSchema);

