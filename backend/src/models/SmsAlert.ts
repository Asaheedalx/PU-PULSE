import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ISmsAlert extends Document {
  _id: Types.ObjectId;
  pu_id: string;
  ward: string;
  channel: 'RATECH' | 'SPO' | 'SELF_RESOLVE' | 'ABSTAIN_HUMAN_REVIEW';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  issue_code: string;
  issue_title: string;
  raw_sms: string;
  hmac_sig: string;
  status: 'OPEN' | 'DISPATCHED';
  ack_sms_reply: string;
  ingestedBy?: Types.ObjectId | null;
  dispatchedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const smsAlertSchema = new Schema<ISmsAlert>(
  {
    pu_id: { type: String, required: true, uppercase: true, index: true },
    ward: { type: String, required: true, index: true },
    channel: {
      type: String,
      enum: ['RATECH', 'SPO', 'SELF_RESOLVE', 'ABSTAIN_HUMAN_REVIEW'],
      required: true,
    },
    severity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      required: true,
    },
    issue_code: { type: String, required: true },
    issue_title: { type: String, required: true },
    raw_sms: { type: String, required: true },
    hmac_sig: { type: String, required: true },
    status: { type: String, enum: ['OPEN', 'DISPATCHED'], default: 'OPEN', index: true },
    ack_sms_reply: { type: String, required: true },
    ingestedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    dispatchedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const SmsAlertModel = mongoose.model<ISmsAlert>('SmsAlert', smsAlertSchema);

