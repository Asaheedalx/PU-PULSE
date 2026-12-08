import mongoose, { Schema, Model } from 'mongoose';

/* 1. Users (Super Admin, State ICT, LGA ICT, and Training/Civic Users) */
const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: { type: String, required: true, trim: true },
    password_hash: { type: String, required: true },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'STATE_ICT', 'LGA_ICT', 'TRAINEE', 'VOTER'],
      default: 'VOTER',
    },
    assigned_state: { type: String, default: null },
    assigned_lga: { type: String, default: null },
    reset_token: { type: String, default: null },
    reset_token_expires: { type: Date, default: null },
  },
  { timestamps: true }
);

/* 2. Polling Units */
const PollingUnitSchema = new Schema({
  pu_id: { type: String, required: true, unique: true, index: true },
  zone: { type: String, default: '' },
  state: { type: String, required: true, index: true },
  lga: { type: String, required: true, index: true },
  ward: { type: String, required: true, index: true },
  settlement: { type: String, default: 'rural' },
  registered_voters: { type: Number, default: 0 },
  accessible_venue: { type: Boolean, default: true },
  has_grid_power: { type: Boolean, default: false },
  network_coverage: { type: String, default: 'none' },
  distance_to_lga_hq_km: { type: Number, default: 0 },
});

/* 3. INEC Procedure Manual */
const InecManualSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    channel: { type: String, required: true },
    issue_code: { type: String, required: true, index: true },
    severity: { type: String, required: true },
    signals: [{ phrase: String, weight: Number }],
    self_fix_steps: [String],
    benign_explanations: [String],
    version: { type: String, default: 'INEC-2026-v1' },
  },
  { timestamps: true }
);

/* 4. BVAS-Style Provisioning Codes & Per-PU HMAC Secrets */
const ProvisioningCodeSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    role: { type: String, enum: ['PO', 'SPO', 'RATECH'], required: true },
    scope_id: { type: String, required: true, index: true },
    state: { type: String, default: '' },
    lga: { type: String, default: '' },
    cluster_pu_ids: { type: [String], default: [] },
    hmac_secret: { type: String, required: true },
    issued_by: { type: String, required: true },
    revoked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

/* 5. 2G SMS Alerts & Claim/Dispatch Locks */
const SmsAlertSchema = new Schema(
  {
    pu_id: { type: String, required: true, index: true },
    state: { type: String, default: null, index: true },
    lga: { type: String, default: null, index: true },
    ward: { type: String, default: null, index: true },
    channel: { type: String, required: true, index: true },
    severity: { type: String, required: true },
    issue_code: { type: String, required: true },
    issue_title: { type: String, required: true },
    explanation: { type: String, required: true },
    benign_explanations: { type: [String], default: [] },
    pu_context: { type: Schema.Types.Mixed, default: null },
    raw_sms: { type: String, required: true },
    ack_sms: { type: String, required: true },
    status: { type: String, enum: ['OPEN', 'DISPATCHED'], default: 'OPEN' },
    claimed_by: { type: String, default: null },
    claimed_at: { type: String, default: null },
  },
  { timestamps: true }
);

/* 6. Immutable Audit Trail */
const AuditLogSchema = new Schema({
  actor_role: { type: String, required: true },
  action: { type: String, required: true },
  target_id: { type: String, required: true },
  details: { type: String, default: '' },
  timestamp_utc: { type: String, default: () => new Date().toISOString() },
});

export const UserModel: Model<any> =
  mongoose.models.User || mongoose.model('User', UserSchema);

export const PollingUnitModel: Model<any> =
  mongoose.models.PollingUnit || mongoose.model('PollingUnit', PollingUnitSchema);

export const InecManualModel: Model<any> =
  mongoose.models.InecManual || mongoose.model('InecManual', InecManualSchema);

export const ProvisioningCodeModel: Model<any> =
  mongoose.models.ProvisioningCode ||
  mongoose.model('ProvisioningCode', ProvisioningCodeSchema);

export const SmsAlertModel: Model<any> =
  mongoose.models.SmsAlert || mongoose.model('SmsAlert', SmsAlertSchema);

export const AuditLogModel: Model<any> =
  mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);