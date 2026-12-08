import crypto from 'crypto';
import { CommandChannel, PollingUnit, SeverityLevel } from './types';

const HMAC_SECRET = process.env.POPULSE_SMS_SECRET || 'demo-synthetic-key-not-for-prod';
const CONFIDENCE_THRESHOLD = 0.65;

interface TriageResult {
  label: string;
  channel: CommandChannel;
  severity: SeverityLevel;
  issue_code: string;
  confidence: number;
  explanation: string;
  benign_explanations: string[];
  sms_payload: string;
}

const RULES: Array<{
  issue_code: string;
  channel: CommandChannel;
  severity: SeverityLevel;
  keywords: string[];
  explanation: string;
  benign: string[];
}> = [
  {
    issue_code: 'BVAS_BIO_FAIL',
    channel: 'RATECH',
    severity: 'HIGH',
    keywords: ['bvas', 'fingerprint', 'thumbprint', 'biometric', 'facial', 'accreditation', 'scanner', 'freeze', 'hang', 'no dey capture'],
    explanation: 'Detected BVAS hardware or biometric accreditation malfunction. Routed to RATECH for technical intervention.',
    benign: [
      'Dry or dusty fingers preventing optical capture (clean sensor and retry facial accreditation).',
      'Temporary BVAS app cache freeze resolvable via soft restart before hardware replacement.',
    ],
  },
  {
    issue_code: 'BVAS_PWR_CRIT',
    channel: 'RATECH',
    severity: 'CRITICAL',
    keywords: ['battery', 'power bank', 'charging', 'dead', 'switched off', 'no light', 'ec8a scan'],
    explanation: 'Detected critical BVAS power or Smart EC8A upload hardware issue. Routed to RATECH.',
    benign: [
      'Loose USB-C charging cable or uncharged backup power bank.',
      'Screen brightness set to maximum accelerating battery drain.',
    ],
  },
  {
    issue_code: 'MAT_SHORTAGE',
    channel: 'SPO',
    severity: 'CRITICAL',
    keywords: ['ballot', 'shortage', 'missing', 'stamp', 'ink', 'ec8a', 'form', 'box', 'finish', 'incomplete', 'materials'],
    explanation: 'Detected sensitive or non-sensitive electoral material shortage. Routed to SPO for Ward/RAC replenishment.',
    benign: [
      'Materials may still be inside a secondary sealed RAC transit bag.',
      'Miscount during initial morning inventory check at the polling unit.',
    ],
  },
  {
    issue_code: 'REG_DISPUTE',
    channel: 'SPO',
    severity: 'MEDIUM',
    keywords: ['register', 'pvc', 'voter list', 'name missing', 'queue', 'crowd', 'conduct', 'agent', 'dispute'],
    explanation: 'Detected voter register, PVC verification, or polling unit conduct issue. Routed to SPO.',
    benign: [
      'Voter may be assigned to an adjacent polling unit within the same ward.',
      'Normal peak-hour queue congestion requiring APO III crowd-control adjustment.',
    ],
  },
];

export function buildSmsPayload(
  puId: string,
  channel: CommandChannel,
  severity: SeverityLevel,
  issueCode: string
): string {
  const ts = Math.floor(Date.now() / 1000).toString(36).toUpperCase();
  const body = `POP|${puId}|${channel}|${severity[0]}|${issueCode}|${ts}`;
  const sig = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  // Guaranteed well under 160 GSM-7 characters
  return `${body}|${sig}`.slice(0, 160);
}

export function classifyIncident(text: string, pu: PollingUnit | null): TriageResult {
  const normalized = text.toLowerCase();
  let bestRule = null;
  let maxHits = 0;

  for (const rule of RULES) {
    const hits = rule.keywords.filter((kw) => normalized.includes(kw)).length;
    if (hits > maxHits) {
      maxHits = hits;
      bestRule = rule;
    }
  }

  const puId = pu?.pu_id || 'SIM-UNKNOWN';

  // Abstention guardrail if confidence is below threshold
  if (!bestRule || maxHits === 0) {
    return {
      label: 'needs_review',
      channel: 'NEEDS_REVIEW',
      severity: 'MEDIUM',
      issue_code: 'UNCLASSIFIED',
      confidence: 0.42,
      explanation: 'Confidence below 0.65 abstention threshold. Officer or Ward supervisor must manually confirm whether this requires RATECH or SPO.',
      benign_explanations: [
        'Report text is too brief or uses local shorthand not yet mapped in the offline vocabulary.',
        'Issue may be a routine procedural question resolvable using the offline INEC manual.',
      ],
      sms_payload: buildSmsPayload(puId, 'NEEDS_REVIEW', 'MEDIUM', 'UNCLASSIFIED'),
    };
  }

  // Deterministic confidence score bounded between 0.70 and 0.96
  const confidence = Math.min(0.96, Number((0.68 + maxHits * 0.1).toFixed(2)));
  let severity = bestRule.severity;

  // Escalate severity if PU has high voter count and no grid/network
  if (pu && pu.registered_voters >= 1000 && pu.network_coverage === 'none' && severity === 'HIGH') {
    severity = 'CRITICAL';
  }

  const finalLabel = confidence < CONFIDENCE_THRESHOLD ? 'needs_review' : `${bestRule.channel.toLowerCase()}_escalation`;

  return {
    label: finalLabel,
    channel: bestRule.channel,
    severity,
    issue_code: bestRule.issue_code,
    confidence,
    explanation: bestRule.explanation,
    benign_explanations: bestRule.benign,
    sms_payload: buildSmsPayload(puId, bestRule.channel, severity, bestRule.issue_code),
  };
}