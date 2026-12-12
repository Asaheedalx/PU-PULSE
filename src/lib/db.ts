import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { parse } from 'csv-parse/sync';
import { connectDB } from './mongodb';

const DEFAULT_GATEWAY_NUMBER =
  process.env.NEXT_PUBLIC_SMS_GATEWAY_NUMBER || '+2348167022896';

const SystemConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true },
    updated_by: { type: String, default: 'SYSTEM' },
  },
  { timestamps: true }
);

const SystemConfigModel =
  mongoose.models.SystemConfig || mongoose.model('SystemConfig', SystemConfigSchema);

export async function getSmsGatewayNumber(): Promise<string> {
  await connectDB();
  const doc: any = await SystemConfigModel.findOne({ key: 'sms_gateway_number' }).lean();
  return doc?.value || DEFAULT_GATEWAY_NUMBER;
}

export async function setSmsGatewayNumber(
  gatewayNumber: string,
  actorRole: string
): Promise<string> {
  await connectDB();
  const cleaned = gatewayNumber.replace(/[^\d+]/g, '').trim();
  await SystemConfigModel.findOneAndUpdate(
    { key: 'sms_gateway_number' },
    { $set: { value: cleaned, updated_by: actorRole } },
    { upsert: true, new: true }
  );
  await logAudit(actorRole, 'GATEWAY_UPDATED', 'sms_gateway', `Gateway number set to ${cleaned}`);
  return cleaned;
}
import {
  UserModel,
  PollingUnitModel,
  InecManualModel,
  ProvisioningCodeModel,
  SmsAlertModel,
  AuditLogModel,
} from './models';
import { OFFLINE_INEC_GUIDE, GuideItem } from './offline-guide';
import { PollingUnit } from './types';

/* ---------------- PASSWORD HASHING ---------------- */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

/* ---------------- AUDIT LOGS ---------------- */
export async function logAudit(
  actorRole: string,
  action: string,
  targetId: string,
  details = ''
) {
  await connectDB();
  await AuditLogModel.create({
    actor_role: actorRole,
    action,
    target_id: targetId,
    details,
    timestamp_utc: new Date().toISOString(),
  });
}

export async function listAuditLogs(limit = 100) {
  await connectDB();
  const rows = await AuditLogModel.find().sort({ timestamp_utc: -1 }).limit(limit).lean();
  return rows.map((r: any) => ({
    id: String(r._id),
    actor_role: r.actor_role,
    action: r.action,
    target_id: r.target_id,
    details: r.details,
    timestamp_utc: r.timestamp_utc,
  }));
}

/* ---------------- AUTO-SEED ON FIRST BOOT ---------------- */
let seeded = false;

export async function ensureSeeded() {
  await connectDB();
  if (seeded) return;

  // 1. Seed or Migrate Super Admin
  const legacyAdmin = await UserModel.findOne({ email: 'admin@inec.gov.ng' });
  const demoAdmin = await UserModel.findOne({ email: 'admin@pupulse.demo' });

  if (legacyAdmin && !demoAdmin) {
    legacyAdmin.email = 'admin@pupulse.demo';
    legacyAdmin.password_hash = hashPassword('Admin2027!');
    await legacyAdmin.save();
  } else if (!demoAdmin) {
    await UserModel.create({
      email: 'admin@pupulse.demo',
      username: 'National ICT Super Admin',
      password_hash: hashPassword('Admin2027!'),
      role: 'SUPER_ADMIN',
    });
    await logAudit('SYSTEM', 'AUTO_SEED_ADMIN', 'admin@pupulse.demo', 'Default Super Admin created');
  }

  // 2. Seed Polling Units
  const puCount = await PollingUnitModel.countDocuments();
  if (puCount === 0) {
    const csvPath = path.join(process.cwd(), 'data', 'synthetic', 'polling_units_synthetic.csv');
    if (fs.existsSync(csvPath)) {
      const raw = fs.readFileSync(csvPath, 'utf-8');
      const records = parse(raw, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, string>[];

      const docs = records
        .filter((r) => r.pu_id)
        .map((r) => ({
          pu_id: r.pu_id,
          zone: r.zone || '',
          state: r.state || '',
          lga: r.lga || '',
          ward: r.ward || '',
          settlement: r.settlement || 'rural',
          registered_voters: Number(r.registered_voters) || 0,
          accessible_venue: r.accessible_venue?.toLowerCase() === 'true',
          has_grid_power: r.has_grid_power?.toLowerCase() === 'true',
          network_coverage: r.network_coverage || 'none',
          distance_to_lga_hq_km: Number(r.distance_to_lga_hq_km) || 0,
        }));

      if (docs.length > 0) {
        await PollingUnitModel.insertMany(docs, { ordered: false }).catch(() => {});
        await logAudit('SYSTEM', 'AUTO_SEED_PUS', 'polling_units', `Seeded ${docs.length} synthetic PUs`);
      }
    }
  }

  // 3. Seed INEC Manual
  const manualCount = await InecManualModel.countDocuments();
  if (manualCount === 0) {
    await InecManualModel.insertMany(
      OFFLINE_INEC_GUIDE.map((g) => ({ ...g, version: 'INEC-2026-v1' })),
      { ordered: false }
    ).catch(() => {});
    await logAudit('SYSTEM', 'AUTO_SEED_MANUAL', 'inec_manual', `Seeded ${OFFLINE_INEC_GUIDE.length} procedures`);
  }

  // 4. Seed Default Demo PU Code
  const codeCount = await ProvisioningCodeModel.countDocuments();
  if (codeCount === 0) {
    await ProvisioningCodeModel.create({
      code: 'PU-SIM00002-2027',
      role: 'PO',
      scope_id: 'SIM-00002',
      state: 'Benue',
      lga: 'Benue LGA-1',
      hmac_secret: process.env.POPULSE_SMS_SECRET || 'demo-synthetic-key-not-for-prod',
      issued_by: 'SYSTEM_DEMO',
      revoked: false,
    });
  }

  seeded = true;
}

/* ---------------- POLLING UNITS ---------------- */
export async function getDbPollingUnits(): Promise<PollingUnit[]> {
  await ensureSeeded();
  const rows = await PollingUnitModel.find().sort({ pu_id: 1 }).lean();
  return rows.map((r: any) => ({
    pu_id: r.pu_id,
    zone: r.zone,
    state: r.state,
    lga: r.lga,
    ward: r.ward,
    settlement: r.settlement,
    registered_voters: r.registered_voters,
    accessible_venue: r.accessible_venue,
    has_grid_power: r.has_grid_power,
    network_coverage: r.network_coverage,
    distance_to_lga_hq_km: r.distance_to_lga_hq_km,
  }));
}

export async function getDbPollingUnitById(puId: string): Promise<PollingUnit | null> {
  await ensureSeeded();
  const r: any = await PollingUnitModel.findOne({
    pu_id: new RegExp(`^${puId}$`, 'i'),
  }).lean();
  if (!r) return null;
  return {
    pu_id: r.pu_id,
    zone: r.zone,
    state: r.state,
    lga: r.lga,
    ward: r.ward,
    settlement: r.settlement,
    registered_voters: r.registered_voters,
    accessible_venue: r.accessible_venue,
    has_grid_power: r.has_grid_power,
    network_coverage: r.network_coverage,
    distance_to_lga_hq_km: r.distance_to_lga_hq_km,
  };
}

export async function ingestPollingUnitsCsv(csvText: string, actorRole: string): Promise<number> {
  await ensureSeeded();
  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  const ops = records
    .filter((r) => r.pu_id)
    .map((r) => ({
      updateOne: {
        filter: { pu_id: r.pu_id },
        update: {
          $set: {
            pu_id: r.pu_id,
            zone: r.zone || '',
            state: r.state || '',
            lga: r.lga || '',
            ward: r.ward || '',
            settlement: r.settlement || 'rural',
            registered_voters: Number(r.registered_voters) || 0,
            accessible_venue: r.accessible_venue?.toLowerCase() === 'true',
            has_grid_power: r.has_grid_power?.toLowerCase() === 'true',
            network_coverage: r.network_coverage || 'none',
            distance_to_lga_hq_km: Number(r.distance_to_lga_hq_km) || 0,
          },
        },
        upsert: true,
      },
    }));

  if (ops.length > 0) {
    await PollingUnitModel.bulkWrite(ops);
  }
  await logAudit(actorRole, 'CSV_UPLOAD_PUS', 'polling_units', `Uploaded ${ops.length} polling unit rows`);
  return ops.length;
}

/* ---------------- INEC MANUAL ---------------- */
export async function getDbManual(): Promise<GuideItem[]> {
  await ensureSeeded();
  const rows = await InecManualModel.find().sort({ updatedAt: -1 }).lean();
  return rows.map((r: any) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    channel: r.channel,
    issue_code: r.issue_code,
    severity: r.severity,
    signals: r.signals || [],
    self_fix_steps: r.self_fix_steps || [],
    benign_explanations: r.benign_explanations || [],
  }));
}

export async function replaceDbManual(items: GuideItem[], version: string): Promise<number> {
  await ensureSeeded();
  if (!items.length) return 0;
  // Appends new PDF sections so you can upload all 3 INEC manuals together
  await InecManualModel.insertMany(
    items.map((item) => ({ ...item, version })),
    { ordered: false }
  );
  return items.length;
}

export async function upsertManualEntry(item: GuideItem, actorRole: string, version = 'INEC-2026-v2') {
  await ensureSeeded();
  await InecManualModel.findOneAndUpdate(
    { id: item.id },
    { ...item, version },
    { upsert: true, new: true }
  );
  await logAudit(actorRole, 'MANUAL_UPDATED', item.issue_code, `Saved "${item.title}" (${version})`);
}

/* ---------------- PROVISIONING CODES & PER-PU HMAC ---------------- */
export async function generateProvisioningCode(params: {
  role: 'PO' | 'SPO' | 'RATECH';
  scope_id: string;
  state?: string;
  lga?: string;
  cluster_pu_ids?: string[];
  issued_by: string;
}) {
  await ensureSeeded();
  const prefix = params.role === 'RATECH' ? 'RAT' : params.role;
  const cleanScope = params.scope_id.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  const code = `${prefix}-${cleanScope}-${rand}`;
  const hmac_secret = crypto.randomBytes(16).toString('hex');

  const doc = await ProvisioningCodeModel.create({
    code,
    role: params.role,
    scope_id: params.scope_id,
    state: params.state || '',
    lga: params.lga || '',
    cluster_pu_ids: params.cluster_pu_ids || [],
    hmac_secret,
    issued_by: params.issued_by,
    revoked: false,
  });

  await logAudit(params.issued_by, 'CODE_GENERATED', code, `Role=${params.role}, Scope=${params.scope_id}`);
  return {
    code: doc.code,
    role: doc.role,
    scope_id: doc.scope_id,
    hmac_secret: doc.hmac_secret,
    created_at: doc.createdAt,
  };
}

export async function listProvisioningCodes(filter?: { state?: string; lga?: string }) {
  await ensureSeeded();
  const query: Record<string, unknown> = {};
  if (filter?.state) query.state = filter.state;
  if (filter?.lga) query.lga = filter.lga;

  const rows = await ProvisioningCodeModel.find(query).sort({ createdAt: -1 }).limit(100).lean();
  return rows.map((r: any) => ({
    code: r.code,
    role: r.role,
    scope_id: r.scope_id,
    state: r.state,
    lga: r.lga,
    cluster_pu_ids: r.cluster_pu_ids || [],
    revoked: Boolean(r.revoked),
    issued_by: r.issued_by,
    created_at: r.createdAt,
  }));
}

export async function revokeProvisioningCode(code: string, actorRole: string) {
  await ensureSeeded();
  await ProvisioningCodeModel.updateOne({ code }, { $set: { revoked: true } });
  await logAudit(actorRole, 'CODE_REVOKED', code, 'Access code & HMAC key invalidated');
}

export async function activateProvisioningCode(code: string) {
  await ensureSeeded();
  const row: any = await ProvisioningCodeModel.findOne({
    code: code.trim().toUpperCase(),
    revoked: false,
  }).lean();
  if (!row) return null;
  return {
    code: row.code,
    role: row.role,
    scope_id: row.scope_id,
    cluster_pu_ids: row.cluster_pu_ids || [],
    hmac_secret: row.hmac_secret,
  };
}

export async function getActiveHmacSecretsForPu(puId: string): Promise<string[]> {
  await ensureSeeded();
  const rows = await ProvisioningCodeModel.find({
    role: 'PO',
    scope_id: new RegExp(`^${puId}$`, 'i'),
    revoked: false,
  }).lean();

  const secrets = rows.map((r: any) => r.hmac_secret);
  secrets.push(process.env.POPULSE_SMS_SECRET || 'demo-synthetic-key-not-for-prod');
  return Array.from(new Set(secrets));
}

/* ---------------- SMS ALERTS & CLAIM LOCKING ---------------- */
export async function saveSmsAlert(alert: {
  pu_id: string;
  state?: string | null;
  lga?: string | null;
  ward?: string | null;
  channel: string;
  severity: string;
  issue_code: string;
  issue_title: string;
  explanation: string;
  benign_explanations: string[];
  pu_context: Record<string, unknown> | null;
  raw_sms: string;
  ack_sms: string;
  timestamp_utc: string;
}) {
  await ensureSeeded();
  const doc = await SmsAlertModel.create({
    ...alert,
    status: 'OPEN',
  });
  await logAudit('GATEWAY', 'SMS_INGESTED', String(doc._id), `${alert.pu_id} -> ${alert.channel} (${alert.issue_code})`);
  return {
    id: String(doc._id),
    ...alert,
    status: 'OPEN' as const,
    claimed_by: null,
    claimed_at: null,
  };
}

export async function listSmsAlerts(filter?: { state?: string; lga?: string; ward?: string }) {
  await ensureSeeded();
  const query: Record<string, unknown> = {};
  if (filter?.state) query.state = filter.state;
  if (filter?.lga) query.lga = filter.lga;
  if (filter?.ward) query.ward = filter.ward;

  const rows = await SmsAlertModel.find(query).sort({ createdAt: -1 }).limit(150).lean();
  return rows.map((r: any) => ({
    id: String(r._id),
    pu_id: r.pu_id,
    state: r.state,
    lga: r.lga,
    ward: r.ward,
    channel: r.channel,
    severity: r.severity,
    issue_code: r.issue_code,
    issue_title: r.issue_title,
    explanation: r.explanation,
    benign_explanations: r.benign_explanations || [],
    pu_context: r.pu_context || null,
    raw_sms: r.raw_sms,
    ack_sms: r.ack_sms,
    status: r.status,
    claimed_by: r.claimed_by,
    claimed_at: r.claimed_at,
    timestamp_utc: r.createdAt ? new Date(r.createdAt).toISOString() : '',
  }));
}

export async function getSmsAlertById(id: string) {
  await ensureSeeded();
  const r: any = await SmsAlertModel.findById(id).lean();
  if (!r) return null;
  return {
    id: String(r._id),
    pu_id: r.pu_id,
    state: r.state,
    lga: r.lga,
    ward: r.ward,
    channel: r.channel,
    status: r.status,
    pu_context: r.pu_context || null,
  };
}

export async function claimSmsAlert(id: string, claimedBy: string) {
  await ensureSeeded();
  const now = new Date().toISOString();
  const res = await SmsAlertModel.updateOne(
    { _id: id, status: 'OPEN' },
    { $set: { status: 'DISPATCHED', claimed_by: claimedBy, claimed_at: now } }
  );
  if (res.modifiedCount > 0) {
    await logAudit(claimedBy, 'ALERT_CLAIMED_DISPATCHED', id, `ACK dispatched at ${now}`);
    return { updated: true, claimed_by: claimedBy, claimed_at: now };
  }
  return { updated: false };
}