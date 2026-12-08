import crypto from 'crypto';
import {
  getLogisticsDeliveries,
  getPollingUnitById,
  getPollingUnits,
  getSyntheticResults,
} from './data-loader';
import { OFFLINE_INEC_GUIDE } from './offline-guide';

const HMAC_SECRET = process.env.POPULSE_SMS_SECRET || 'demo-synthetic-key-not-for-prod';

/* ---------- 1. 2G SMS HMAC Verifier & Decoder ---------- */
export function verifyAndDecodeSms(rawSms: string) {
  const parts = rawSms.trim().split('|');
  if ((parts.length !== 7 && parts.length !== 8) || parts[0] !== 'POP') {
    return { valid: false, error: 'Malformed PU-PULSE SMS packet. Expected 7 or 8 pipe-delimited fields.' };
  }

  const hasNote = parts.length === 8;
  const prefix = parts[0];
  const pu_id = parts[1];
  const channel = parts[2];
  const sevCode = parts[3];
  const issue_code = parts[4];
  const officer_note = hasNote ? parts[5] : '';
  const ts36 = hasNote ? parts[6] : parts[5];
  const sig = hasNote ? parts[7] : parts[6];

  const body = hasNote
    ? `${prefix}|${pu_id}|${channel}|${sevCode}|${issue_code}|${officer_note}|${ts36}`
    : `${prefix}|${pu_id}|${channel}|${sevCode}|${issue_code}|${ts36}`;

  const expectedSig = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(body)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  const valid = sig === expectedSig;
  const severityMap: Record<string, string> = {
    C: 'CRITICAL',
    H: 'HIGH',
    M: 'MEDIUM',
    L: 'LOW',
  };

  const pu = getPollingUnitById(pu_id);
  const guide = OFFLINE_INEC_GUIDE.find((g) => g.issue_code === issue_code);

  const issue_title =
    guide?.title ||
    (issue_code === 'MANUAL_TECH'
      ? 'BVAS / Technical Support Request'
      : issue_code === 'MANUAL_OPS'
      ? 'Polling Unit Support Request'
      : `Field Alert (${issue_code})`);

  const notePrefix = officer_note ? `PO Message: "${officer_note}" — ` : '';
  const explanation = guide
    ? `${notePrefix}Verified SMS from ${pu_id}${pu ? ` (${pu.ward}, ${pu.registered_voters} voters, ${pu.network_coverage} network)` : ''}. Matched "${guide.title}".`
    : `${notePrefix}Verified SMS from ${pu_id} routed to ${channel}.`;

  return {
    valid,
    error: valid ? null : 'HMAC signature mismatch (possible spoofed or corrupted SMS).',
    human_review_required: true,
    decoded: {
      pu_id,
      channel,
      severity: severityMap[sevCode] || 'MEDIUM',
      issue_code,
      issue_title,
      officer_note,
      explanation,
      benign_explanations: guide?.benign_explanations || [
        'Field officer escalated manually; confirm exact on-site condition via return SMS.',
      ],
      recommended_steps: guide?.self_fix_steps || [],
      pu_context: pu
        ? {
            ward: pu.ward,
            lga: pu.lga,
            state: pu.state,
            settlement: pu.settlement,
            registered_voters: pu.registered_voters,
            network_coverage: pu.network_coverage,
            distance_to_lga_hq_km: pu.distance_to_lga_hq_km,
          }
        : null,
      timestamp_utc: new Date(parseInt(ts36, 36) * 1000).toISOString(),
      ack_sms: `ACK|${pu_id}|${channel}_DISPATCHED|${ts36}`,
    },
  };
}

/* ---------- 2. Track 2C: Logistics Delay Predictor ---------- */
export function runLogisticsRiskModel() {
  const deliveries = getLogisticsDeliveries();
  const puMap = new Map(getPollingUnits().map((u) => [u.pu_id, u]));

  const predictions = deliveries.map((d) => {
    const pu = puMap.get(d.pu_id);
    const voters = pu?.registered_voters ?? 500;
    const net = pu?.network_coverage ?? 'none';

    // Weighted risk model calibrated on distance, rural terrain, late dispatch, vehicle, and incomplete kit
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
    const label = confidence >= 0.65 ? 'high_delay_risk' : confidence >= 0.45 ? 'moderate_delay_risk' : 'on_track';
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

  // Sort highest voter-weighted risk first for SPO dispatch planning
  return predictions.sort((a, b) => b.priority_index - a.priority_index);
}

/* ---------- 3. Track 2D: Anomaly Detector & Explainer ---------- */
export function runAnomalyExplainer() {
  const rows = getSyntheticResults();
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

    // 1. Accredited exceeds registered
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

    // 2. Sum mismatch (votes + rejected != accredited)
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

    // 3. Duplicated from previous unit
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

    // 4. Suspicious round numbers (all 5 party counts divisible by 10 and > 0)
    const partyVotes = [r.votes_A, r.votes_B, r.votes_C, r.votes_D, r.votes_E];
    const allRound = partyVotes.every((v) => v > 0 && v % 10 === 0);
    if (allRound) {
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
    alerts_per_1000: Number(((flagged.length / rows.length) * 1000).toFixed(1)),
    flagged,
  };
}