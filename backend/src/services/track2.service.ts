import crypto from 'crypto';
import { env } from '../config/env';
import { PollingUnitModel } from '../models/PollingUnit';
import { LogisticsDeliveryModel } from '../models/LogisticsDelivery';
import { ElectionResultModel } from '../models/ElectionResult';

const CONFIDENCE_THRESHOLD = 0.65;

const ISSUE_TITLES: Record<string, string> = {
  BVAS_HANG_LAG: 'BVAS Slowing Down / Hanging During Accreditation',
  BVAS_POWER_FAIL: 'BVAS Power / Battery Critical Failure',
  BVAS_BIOMETRIC_FAIL: 'BVAS Biometric / Fingerprint Capture Failure',
  VOTE_BUYING_DISPUTE: 'Party Agent Dispute / Voter Showing Marked Ballot',
  MATERIAL_SHORTAGE: 'Ballot Paper, Ink, Stamp, or Form EC8A Shortage',
  UNCLASSIFIED_ESCALATION: 'Manual Escalation (Requires Supervisor Review)',
};

const TRIAGE_RULES: Array<{
  issue_code: string;
  label: string;
  channel: 'RATECH' | 'SPO' | 'SELF_RESOLVE' | 'ABSTAIN_HUMAN_REVIEW';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  signals: Array<{ phrase: string; weight: number }>;
  benign_explanations: string[];
}> = [
  {
    issue_code: 'BVAS_HANG_LAG',
    label: 'bvas_hardware_lag',
    channel: 'RATECH',
    severity: 'HIGH',
    signals: [
      { phrase: 'slow', weight: 3 },
      { phrase: 'lag', weight: 3 },
      { phrase: 'hang', weight: 3 },
      { phrase: 'freeze', weight: 3 },
      { phrase: 'froze', weight: 3 },
      { phrase: 'stuck', weight: 2.5 },
      { phrase: 'reboot', weight: 2.5 },
      { phrase: 'bvas', weight: 1.5 },
    ],
    benign_explanations: [
      'Local BVAS memory buffer congestion after continuous accreditation.',
      'Direct sunlight / thermal throttling slowing down device processor.',
    ],
  },
  {
    issue_code: 'BVAS_POWER_FAIL',
    label: 'bvas_power_failure',
    channel: 'RATECH',
    severity: 'CRITICAL',
    signals: [
      { phrase: 'battery', weight: 3 },
      { phrase: 'dead', weight: 3 },
      { phrase: 'power', weight: 2.5 },
      { phrase: 'charging', weight: 2.5 },
      { phrase: 'won\'t turn on', weight: 3 },
      { phrase: 'black screen', weight: 3 },
      { phrase: 'bvas', weight: 1.5 },
    ],
    benign_explanations: [
      'Power bank cable loose or battery depleted due to lack of grid power at venue.',
    ],
  },
  {
    issue_code: 'BVAS_BIOMETRIC_FAIL',
    label: 'bvas_biometric_issue',
    channel: 'RATECH',
    severity: 'MEDIUM',
    signals: [
      { phrase: 'fingerprint', weight: 3 },
      { phrase: 'thumbprint', weight: 3 },
      { phrase: 'biometric', weight: 3 },
      { phrase: 'facial', weight: 2.5 },
      { phrase: 'camera', weight: 2 },
      { phrase: 'scan', weight: 2 },
    ],
    benign_explanations: [
      'Dusty scanner glass or worn/wet fingertips; try facial authentication fallback.',
    ],
  },
  {
    issue_code: 'VOTE_BUYING_DISPUTE',
    label: 'conduct_or_dispute',
    channel: 'SPO',
    severity: 'HIGH',
    signals: [
      { phrase: 'party agent', weight: 3 },
      { phrase: 'vote buying', weight: 3 },
      { phrase: 'dispute', weight: 2.5 },
      { phrase: 'fight', weight: 2.5 },
      { phrase: 'marked ballot', weight: 3 },
      { phrase: 'disrupt', weight: 2.5 },
    ],
    benign_explanations: [
      'Misunderstanding of ballot secrecy rules by a first-time voter or overzealous agent.',
    ],
  },
  {
    issue_code: 'MATERIAL_SHORTAGE',
    label: 'material_shortage',
    channel: 'SPO',
    severity: 'CRITICAL',
    signals: [
      { phrase: 'shortage', weight: 3 },
      { phrase: 'missing', weight: 2.5 },
      { phrase: 'ballot paper', weight: 3 },
      { phrase: 'ec8a', weight: 3 },
      { phrase: 'stamp', weight: 2.5 },
      { phrase: 'ink', weight: 2.5 },
      { phrase: 'materials', weight: 2.5 },
    ],
    benign_explanations: [
      'Incomplete material packing at the RAC dispatch point or delayed replenishment.',
    ],
  },
];

export function computeHmac8(message: string): string {
  return crypto
    .createHmac('sha256', env.POPULSE_SMS_SECRET)
    .update(message)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

export function buildSmsPayload(
  channel: 'RATECH' | 'SPO' | 'SELF_RESOLVE' | 'ABSTAIN_HUMAN_REVIEW',
  puId: string,
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  issueCode: string
): string {
  const target = channel === 'RATECH' ? 'RATECH' : 'SPO';
  const body = `PP|${target}|${puId}|${severity}|${issueCode}`;
  const sig = computeHmac8(body);
  return `${body}|${sig}`;
}

export function classifyIncident(
  text: string,
  pu: { pu_id: string; ward?: string } | null
) {
  const normalized = text.toLowerCase();
  let bestRule = null;
  let bestScore = 0;

  for (const rule of TRIAGE_RULES) {
    let score = 0;
    for (const sig of rule.signals) {
      if (normalized.includes(sig.phrase)) score += sig.weight;
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  const puId = pu?.pu_id || 'SIM-UNKNOWN';
  const confidence = bestRule ? Math.min(0.96, Number((0.45 + bestScore * 0.08).toFixed(2))) : 0.35;

  if (!bestRule || confidence < CONFIDENCE_THRESHOLD) {
    const sms_payload = buildSmsPayload('SPO', puId, 'MEDIUM', 'UNCLASSIFIED_ESCALATION');
    return {
      label: 'abstain_human_review',
      confidence,
      channel: 'ABSTAIN_HUMAN_REVIEW' as const,
      severity: 'MEDIUM' as const,
      issue_code: 'UNCLASSIFIED_ESCALATION',
      explanation: `Confidence (${confidence}) is below the ${CONFIDENCE_THRESHOLD} safety threshold. Escalating for human supervisor review.`,
      sms_payload,
      benign_explanations: [
        'Incident description may use local phrasing not covered by deterministic rules.',
      ],
    };
  }

  const sms_payload = buildSmsPayload(bestRule.channel, puId, bestRule.severity, bestRule.issue_code);
  return {
    label: bestRule.label,
    confidence,
    channel: bestRule.channel,
    severity: bestRule.severity,
    issue_code: bestRule.issue_code,
    explanation: `Matched ${bestRule.issue_code} with confidence ${confidence}. Recommended escalation channel: ${bestRule.channel}.`,
    sms_payload,
    benign_explanations: bestRule.benign_explanations,
  };
}

export async function verifyAndDecodeSms(rawSms: string) {
  const trimmed = rawSms.trim();
  const parts = trimmed.split('|');

  if (parts.length !== 6 || parts[0] !== 'PP') {
    return {
      valid: false as const,
      error: 'Invalid PO-Pulse SMS format. Expected: PP|<CHANNEL>|<PU_ID>|<SEVERITY>|<ISSUE_CODE>|<SIG>',
    };
  }

  const [, channelRaw, puIdRaw, severityRaw, issueCode, providedSig] = parts;
  const body = parts.slice(0, 5).join('|');
  const expectedSig = computeHmac8(body);

  if (providedSig.toUpperCase() !== expectedSig) {
    return {
      valid: false as const,
      error: 'HMAC-SHA256 signature verification failed. Packet may be corrupted or spoofed.',
    };
  }

  const puId = puIdRaw.toUpperCase();
  const pu = await PollingUnitModel.findOne({ pu_id: puId }).lean();
  const channel = (['RATECH', 'SPO'].includes(channelRaw) ? channelRaw : 'SPO') as 'RATECH' | 'SPO';
  const severity = (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(severityRaw)
    ? severityRaw
    : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  return {
    valid: true as const,
    decoded: {
      channel,
      pu_id: puId,
      ward: pu?.ward ?? 'Unknown Ward',
      severity,
      issue_code: issueCode,
      issue_title: ISSUE_TITLES[issueCode] ?? issueCode,
      raw_sms: trimmed,
      hmac_sig: providedSig.toUpperCase(),
      ack_sms_reply: `PP-ACK|${puId}|${channel}|DISPATCHED`,
      pu_context: pu ?? null,
    },
  };
}

export async function runLogisticsRiskModel() {
  const [deliveries, units] = await Promise.all([
    LogisticsDeliveryModel.find().lean(),
    PollingUnitModel.find().lean(),
  ]);

  const puMap = new Map(units.map((u) => [u.pu_id, u]));

  const predictions = deliveries.map((d) => {
    const pu = puMap.get(d.pu_id);
    const voters = pu?.registered_voters ?? 500;
    const net = pu?.network_coverage ?? 'none';

    let riskScore = 0.1;
    const factors: string[] = [];

    if (d.distance_km >= 45) {
      riskScore += 0.3;
      factors.push(`long transit distance (${d.distance_km} km)`);
    } else if (d.distance_km >= 25) {
      riskScore += 0.15;
    }

    if (d.settlement === 'rural') {
      riskScore += 0.18;
      factors.push('rural terrain');
    }

    if (d.vehicle === 'boat' || d.vehicle === 'motorcycle') {
      riskScore += 0.12;
      factors.push(`${d.vehicle} transport bottleneck`);
    }

    if (d.dispatch_hour >= 8) {
      riskScore += 0.15;
      factors.push(`late RAC dispatch (${d.dispatch_hour}:00)`);
    }

    if (!d.materials_complete) {
      riskScore += 0.25;
      factors.push('incomplete material kit flagged');
    }

    if (net === 'none' || net === '2G') {
      riskScore += 0.08;
      factors.push(`low/no internet (${net})`);
    }

    const confidence = Math.min(0.97, Number(riskScore.toFixed(2)));
    const label =
      confidence >= 0.65
        ? 'high_delay_risk'
        : confidence >= 0.45
        ? 'moderate_delay_risk'
        : 'on_track';
    const priority_index = Math.round(confidence * voters);

    return {
      id: `log_${d.pu_id}`,
      pu_id: d.pu_id,
      lga: d.lga,
      ward: pu?.ward ?? 'Unknown Ward',
      settlement: d.settlement,
      vehicle: d.vehicle,
      distance_km: d.distance_km,
      dispatch_hour: d.dispatch_hour,
      transit_hours: d.transit_hours,
      materials_complete: d.materials_complete,
      registered_voters: voters,
      network_coverage: net,
      label,
      confidence,
      priority_index,
      explanation:
        factors.length > 0
          ? `Flagged due to ${factors.join(', ')}.`
          : 'Standard urban/short-distance dispatch within normal parameters.',
      human_review_required: true,
    };
  });

  return predictions.sort((a, b) => b.priority_index - a.priority_index);
}

export async function runAnomalyExplainer() {
  const rows = await ElectionResultModel.find().sort({ row_order: 1 }).lean();

  const flagged: Array<{
    id: string;
    pu_id: string;
    label: string;
    confidence: number;
    explanation: string;
    benign_explanations: string[];
    human_review_required: true;
    metrics: {
      registered_voters: number;
      accredited_voters: number;
      total_cast: number;
    };
  }> = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const totalCast =
      r.votes_A + r.votes_B + r.votes_C + r.votes_D + r.votes_E + r.rejected_votes;
    const prev = i > 0 ? rows[i - 1] : null;

    if (r.accredited_voters > r.registered_voters) {
      flagged.push({
        id: `anom_${r.pu_id}_acc`,
        pu_id: r.pu_id,
        label: 'accredited_exceeds_registered',
        confidence: 0.96,
        explanation: `Accredited voters (${r.accredited_voters}) exceed registered voters (${r.registered_voters}) by ${r.accredited_voters - r.registered_voters}.`,
        benign_explanations: [
          'Manual transcription error when copying the BVAS accreditation count onto Form EC8A.',
          'Outdated registered voter figure printed on the summary sheet.',
        ],
        human_review_required: true,
        metrics: {
          registered_voters: r.registered_voters,
          accredited_voters: r.accredited_voters,
          total_cast: totalCast,
        },
      });
      continue;
    }

    if (totalCast !== r.accredited_voters) {
      const diff = Math.abs(totalCast - r.accredited_voters);
      flagged.push({
        id: `anom_${r.pu_id}_sum`,
        pu_id: r.pu_id,
        label: 'sum_mismatch',
        confidence: 0.92,
        explanation: `Total ballots accounted for (${totalCast}) do not match accredited voters (${r.accredited_voters}) — difference of ${diff}.`,
        benign_explanations: [
          'Some accredited voters left the queue before casting a ballot (under-voting).',
          'Simple arithmetic addition error during manual tallying under low light.',
        ],
        human_review_required: true,
        metrics: {
          registered_voters: r.registered_voters,
          accredited_voters: r.accredited_voters,
          total_cast: totalCast,
        },
      });
      continue;
    }

    if (
      prev &&
      r.votes_A === prev.votes_A &&
      r.votes_B === prev.votes_B &&
      r.votes_C === prev.votes_C &&
      r.votes_D === prev.votes_D &&
      r.votes_E === prev.votes_E
    ) {
      flagged.push({
        id: `anom_${r.pu_id}_dup`,
        pu_id: r.pu_id,
        label: 'duplicated_from_previous_unit',
        confidence: 0.89,
        explanation: `Vote breakdown across Parties A–E is identical to the preceding unit (${prev.pu_id}).`,
        benign_explanations: [
          'Data entry clerk accidentally pasted or uploaded the previous unit record twice.',
          'Duplicate row generated during offline-to-online CSV synchronization.',
        ],
        human_review_required: true,
        metrics: {
          registered_voters: r.registered_voters,
          accredited_voters: r.accredited_voters,
          total_cast: totalCast,
        },
      });
      continue;
    }

    const partyVotes = [r.votes_A, r.votes_B, r.votes_C, r.votes_D, r.votes_E];
    if (partyVotes.every((v) => v > 0 && v % 10 === 0)) {
      flagged.push({
        id: `anom_${r.pu_id}_rnd`,
        pu_id: r.pu_id,
        label: 'suspicious_round_numbers',
        confidence: 0.71,
        explanation: `All five party vote totals (${partyVotes.join(', ')}) are exact multiples of 10.`,
        benign_explanations: [
          'Natural statistical coincidence across 900 polling units (base-rate effect).',
          'Preliminary rounded estimate entered before final exact count was reconciled.',
        ],
        human_review_required: true,
        metrics: {
          registered_voters: r.registered_voters,
          accredited_voters: r.accredited_voters,
          total_cast: totalCast,
        },
      });
    }
  }

  return {
    total_records_scanned: rows.length,
    total_flagged: flagged.length,
    alerts_per_1000: rows.length > 0 ? Number(((flagged.length / rows.length) * 1000).toFixed(1)) : 0,
    flagged,
  };
}

