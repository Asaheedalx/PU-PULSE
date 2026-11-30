import { CommandChannel, PollingUnit, SeverityLevel } from './types';

export interface GuideItem {
  id: string;
  title: string;
  category:
    | 'BVAS / Hardware'
    | 'Materials & Forms'
    | 'Voter Register & Conduct'
    | 'INEC Operational SOP';
  channel: CommandChannel;
  issue_code: string;
  severity: SeverityLevel;
  signals: Array<{ phrase: string; weight: number }>;
  self_fix_steps: string[];
  benign_explanations: string[];
}

export const OFFLINE_INEC_GUIDE: GuideItem[] = [
  /* -------- 1. BVAS HANGING / EXTREME LAG (OSUN 2026 SCENARIO) -------- */
  {
    id: 'guide-bvas-hang',
    title: 'BVAS Slowing Down, Lagging, or Hanging During Accreditation',
    category: 'BVAS / Hardware',
    channel: 'RATECH',
    issue_code: 'BVAS_HANG_LAG',
    severity: 'HIGH',
    signals: [
      { phrase: 'slow', weight: 3 },
      { phrase: 'lag', weight: 3 },
      { phrase: 'hang', weight: 3 },
      { phrase: 'freeze', weight: 3 },
      { phrase: 'froze', weight: 3 },
      { phrase: 'taking minutes', weight: 3 },
      { phrase: 'not responding', weight: 3 },
      { phrase: 'stuck', weight: 2.5 },
      { phrase: 'reboot', weight: 2.5 },
      { phrase: 'restart', weight: 2.5 },
    ],
    self_fix_steps: [
      'Do NOT factory reset or clear INEC accreditation data on the BVAS.',
      'Close background tabs and pause accreditation for 30 seconds to let pending reads settle.',
      'Perform a standard soft reboot (power off cleanly and turn back on)—accredited counts are saved locally.',
      'If the BVAS remains unresponsive or takes over 2 minutes per voter after reboot, send the 2G SMS to RATECH immediately.',
    ],
    benign_explanations: [
      'Device overheating in direct sunlight causing CPU thermal throttling.',
      'Temporary app memory buildup after continuous high-volume accreditation.',
    ],
  },

  /* -------- 2. BVAS POWER / WON'T TURN ON -------- */
  {
    id: 'guide-bvas-pwr',
    title: 'BVAS Power Failure / Won’t Turn On / Battery Critical',
    category: 'BVAS / Hardware',
    channel: 'RATECH',
    issue_code: 'BVAS_PWR_CRIT',
    severity: 'CRITICAL',
    signals: [
      { phrase: 'is off', weight: 3 },
      { phrase: 'no come on', weight: 3 },
      { phrase: 'no dey on', weight: 3 },
      { phrase: 'not coming on', weight: 3 },
      { phrase: "won't turn on", weight: 3 },
      { phrase: 'switched off', weight: 3 },
      { phrase: 'power off', weight: 3 },
      { phrase: 'dead', weight: 3 },
      { phrase: 'battery', weight: 2.5 },
      { phrase: 'power bank', weight: 2.5 },
      { phrase: 'charging', weight: 2.5 },
      { phrase: 'blank screen', weight: 2.5 },
      { phrase: 'no light', weight: 2 },
      { phrase: 'off', weight: 1.5 },
    ],
    self_fix_steps: [
      'Hold the BVAS power button firmly for 10–15 seconds to force a hardware wake/reboot.',
      'Confirm the USB-C cable is seated into the INEC-issued power bank and press the power bank button.',
      'Swap to the backup charging cable if available.',
      'If the device stays dead or battery drops below 15%, escalate to RATECH immediately via 2G SMS.',
    ],
    benign_explanations: [
      'Loose USB-C charging cable or unswitched power bank output.',
      'Device entered deep sleep and requires a 10-second hard power-button hold.',
    ],
  },

  /* -------- 3. BVAS BIOMETRIC / FINGERPRINT FAILURE -------- */
  {
    id: 'guide-bvas-bio',
    title: 'BVAS Biometric / Fingerprint Capture Failure',
    category: 'BVAS / Hardware',
    channel: 'RATECH',
    issue_code: 'BVAS_BIO_FAIL',
    severity: 'HIGH',
    signals: [
      { phrase: 'thumbprint', weight: 3 },
      { phrase: 'fingerprint', weight: 3 },
      { phrase: 'biometric', weight: 3 },
      { phrase: 'no dey capture', weight: 3 },
      { phrase: 'not capturing', weight: 3 },
      { phrase: 'facial', weight: 2.5 },
      { phrase: 'scanner', weight: 2.5 },
      { phrase: 'accreditation fail', weight: 2.5 },
    ],
    self_fix_steps: [
      'Wipe the optical fingerprint sensor gently with a dry lint-free cloth.',
      'Ask the voter to clean dust/oil off their thumb and retry up to 3 times.',
      'Switch to Facial Accreditation mode on the BVAS screen.',
      'If both fingerprint and facial authentication fail across multiple voters, escalate to RATECH.',
    ],
    benign_explanations: [
      'Dry, dusty, or worn fingerprints preventing optical capture.',
      'Harsh direct sunlight interfering with facial camera exposure (move under shade).',
    ],
  },

  /* -------- 4. VOTE BUYING / SHOWING MARKED BALLOT (OSUN 2022 SCENARIO) -------- */
  {
    id: 'guide-ballot-secrecy',
    title: 'Party Agent Dispute / Voter Showing Marked Ballot (Vote Buying)',
    category: 'Voter Register & Conduct',
    channel: 'SPO',
    issue_code: 'CONDUCT_SECRECY',
    severity: 'HIGH',
    signals: [
      { phrase: 'show ballot', weight: 3.5 },
      { phrase: 'showing ballot', weight: 3.5 },
      { phrase: 'showing of ballot', weight: 3.5 },
      { phrase: 'vote buying', weight: 3.5 },
      { phrase: 'get paid', weight: 3 },
      { phrase: 'secrecy', weight: 3 },
      { phrase: 'party agent', weight: 2.5 },
      { phrase: 'disagreement', weight: 2.5 },
      { phrase: 'fight', weight: 2.5 },
      { phrase: 'camera', weight: 2.5 },
      { phrase: 'phone in cubicle', weight: 3 },
      { phrase: 'dispute', weight: 2 },
    ],
    self_fix_steps: [
      'Remind all present that INEC uses the Open Secret Ballot System: marking must be strictly secret behind the cubicle.',
      'Phones, cameras, and displaying marked ballot papers to party agents are strictly prohibited under INEC Regulations.',
      'Reposition the voting cubicle so party agents cannot view the voter’s thumbprinting.',
      'If party agents continue disrupting the process, instruct PU security personnel to intervene and escalate to the SPO via 2G SMS.',
    ],
    benign_explanations: [
      'Poorly angled voting cubicle unintentionally exposing voters to bystanders.',
      'Elderly or PWD voter needing an authorized assistant rather than a party agent.',
    ],
  },

  /* -------- 5. SENSITIVE MATERIAL SHORTAGE -------- */
  {
    id: 'guide-mat-short',
    title: 'Ballot Paper, Ink, Stamp, or Form EC8A Shortage',
    category: 'Materials & Forms',
    channel: 'SPO',
    issue_code: 'MAT_SHORTAGE',
    severity: 'CRITICAL',
    signals: [
      { phrase: 'shortage', weight: 3 },
      { phrase: 'don finish', weight: 3 },
      { phrase: 'ec8a', weight: 3 },
      { phrase: 'missing', weight: 2.5 },
      { phrase: 'incomplete', weight: 2.5 },
      { phrase: 'materials', weight: 2.5 },
      { phrase: 'no ink', weight: 2.5 },
      { phrase: 'no stamp', weight: 2.5 },
      { phrase: 'ballot finish', weight: 3.5 },
    ],
    self_fix_steps: [
      'Re-check all sealed RAC transit bags and envelopes with APO I and party agents present.',
      'Verify serial numbers on the EC25B receipt against physical ballot booklets.',
      'If any sensitive material is genuinely missing or exhausted, escalate to SPO immediately.',
    ],
    benign_explanations: [
      'Materials still packed inside a secondary RAC transit envelope.',
      'Initial morning inventory miscount.',
    ],
  },

  /* -------- 6. OPERATIONAL SOP: SIGNING & STAMPING BALLOT PAPERS -------- */
  {
    id: 'guide-sop-sign-ballot',
    title: 'INEC Rule: Signing, Stamping & Folding Ballot Papers',
    category: 'INEC Operational SOP',
    channel: 'SELF_RESOLVE',
    issue_code: 'SOP_SIGN_BALLOT',
    severity: 'LOW',
    signals: [
      { phrase: 'sign ballot', weight: 3.5 },
      { phrase: 'sign the ballot', weight: 3.5 },
      { phrase: 'stamp ballot', weight: 3.5 },
      { phrase: 'stamp the ballot', weight: 3.5 },
      { phrase: 'endorse', weight: 2.5 },
      { phrase: 'fold ballot', weight: 2.5 },
      { phrase: 'back of ballot', weight: 3 },
    ],
    self_fix_steps: [
      'YES — the Presiding Officer (PO) MUST stamp, sign, and date the back of every ballot paper before issuing it to a voter.',
      'Fold the ballot paper vertically with the printed party logos facing inwards so ink does not smudge across boxes.',
      'Unsigned or unstamped ballot papers risk being rejected during sorting and counting.',
      'No SPO/RATECH escalation needed unless your official INEC stamp is missing.',
    ],
    benign_explanations: [
      'Standard INEC polling unit procedure verification — no incident has occurred.',
    ],
  },

  /* -------- 7. OPERATIONAL SOP: PO & APO I-III ARRANGEMENT -------- */
  {
    id: 'guide-sop-arrangement',
    title: 'INEC Rule: Polling Unit Setup & PO / APO I–III Roles',
    category: 'INEC Operational SOP',
    channel: 'SELF_RESOLVE',
    issue_code: 'SOP_PU_ROLES',
    severity: 'LOW',
    signals: [
      { phrase: 'arrange', weight: 3 },
      { phrase: 'arrangement', weight: 3 },
      { phrase: 'po first', weight: 3.5 },
      { phrase: 'apo first', weight: 3.5 },
      { phrase: 'who sits', weight: 3 },
      { phrase: 'roles', weight: 2.5 },
      { phrase: 'duties', weight: 2.5 },
      { phrase: 'setup', weight: 2 },
      { phrase: 'set up', weight: 2 },
    ],
    self_fix_steps: [
      '1. APO III (Queue Controller) stands at the entrance: checks PU assignment and manages priority queues (elderly, pregnant women, PWDs).',
      '2. APO I (BVAS Operator / Poll Clerk) sits first at the table: verifies PVC and authenticates voter biometrics (fingerprint/facial) on BVAS.',
      '3. APO II (Register & Ink) sits next: confirms name on the printed Voter Register, ticks it, and applies indelible ink to the cuticle.',
      '4. PO (Presiding Officer) sits last before the cubicle: stamps, signs, folds, and issues the ballot paper, oversees the ballot box, and manages disputes.',
    ],
    benign_explanations: [
      'Standard INEC polling unit layout verification — no escalation required.',
    ],
  },

  /* -------- 8. OPERATIONAL SOP: NO PVC / TEMPORARY SLIP -------- */
  {
    id: 'guide-sop-no-pvc',
    title: 'INEC Rule: Voter Without PVC or With Temporary Slip',
    category: 'INEC Operational SOP',
    channel: 'SELF_RESOLVE',
    issue_code: 'SOP_PVC_RULE',
    severity: 'LOW',
    signals: [
      { phrase: 'no pvc', weight: 3.5 },
      { phrase: 'without pvc', weight: 3.5 },
      { phrase: 'does not have', weight: 2.5 },
      { phrase: 'printed card', weight: 3 },
      { phrase: 'temporary', weight: 3 },
      { phrase: 'slip', weight: 2.5 },
      { phrase: 'pvc', weight: 2 },
      { phrase: 'voter card', weight: 2 },
    ],
    self_fix_steps: [
      'Strict INEC Policy: NO PVC (or officially authorised INEC downloadable credential per 2026 Guidelines), NO VOTING.',
      'Old temporary registration slips, NIN slips, driver’s licences, or international passports are NOT accepted.',
      'Politely confirm whether the voter’s name is on this PU’s register and explain that physical PVC/valid INEC credential + BVAS authentication are mandatory.',
      'Only escalate to the SPO if the voter refuses to leave and disrupts the queue.',
    ],
    benign_explanations: [
      'Voter genuinely unaware of the mandatory PVC + BVAS requirement.',
    ],
  },
];

export interface OfflineTriageOutput {
  id: string;
  label: string;
  channel: CommandChannel;
  severity: SeverityLevel;
  issue_code: string;
  confidence: number;
  explanation: string;
  self_fix_steps: string[];
  benign_explanations: string[];
  sms_payload: string;
  human_review_required: true;
  created_at: string;
  synced: boolean;
}

const DEMO_SECRET = 'demo-synthetic-key-not-for-prod';

async function computeHmacHex(message: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder();
    const key = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(DEMO_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = await window.crypto.subtle.sign('HMAC', key, enc.encode(message));
    return Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 8)
      .toUpperCase();
  }
  return 'OFFLINE0';
}

export async function runOfflineTriage(
  text: string,
  pu: PollingUnit | null,
  manualOverride?: CommandChannel
): Promise<OfflineTriageOutput> {
  const normalized = text.toLowerCase();
  let bestGuide: GuideItem | null = null;
  let bestScore = 0;

  for (const item of OFFLINE_INEC_GUIDE) {
    let score = 0;
    for (const sig of item.signals) {
      if (normalized.includes(sig.phrase)) {
        score += sig.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestGuide = item;
    }
  }

  const puId = pu?.pu_id || 'SIM-UNKNOWN';
  const ts = Math.floor(Date.now() / 1000).toString(36).toUpperCase();
  const id = `loc_${Math.random().toString(16).slice(2, 10)}`;

  let channel: CommandChannel =
    manualOverride || (bestScore >= 1.5 && bestGuide ? bestGuide.channel : 'NEEDS_REVIEW');
  let severity: SeverityLevel =
    bestScore >= 1.5 && bestGuide ? bestGuide.severity : 'MEDIUM';
  let issue_code =
    bestScore >= 1.5 && bestGuide ? bestGuide.issue_code : 'UNCLASSIFIED';
  let confidence =
    bestScore >= 1.5
      ? Math.min(0.96, Number((0.62 + bestScore * 0.08).toFixed(2)))
      : 0.42;

  if (manualOverride) {
    confidence = 1.0;
    if (bestScore < 1.5) {
      issue_code = manualOverride === 'RATECH' ? 'MANUAL_TECH' : 'MANUAL_OPS';
    }
  }

  if (
    pu &&
    pu.registered_voters >= 1000 &&
    pu.network_coverage === 'none' &&
    severity === 'HIGH'
  ) {
    severity = 'CRITICAL';
  }

  const cleanNote = text
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 55);

  const body = `POP|${puId}|${channel}|${severity[0]}|${issue_code}|${cleanNote}|${ts}`;
  const sig = await computeHmacHex(body);
  const sms_payload = `${body}|${sig}`.slice(0, 160);

  const label =
    confidence < 0.65 && !manualOverride
      ? 'needs_review'
      : channel === 'SELF_RESOLVE'
      ? 'self_resolve_sop'
      : `${channel.toLowerCase()}_escalation`;

  const explanation =
    confidence < 0.65 && !manualOverride
      ? 'Confidence below 0.65 abstention threshold. Please tap RATECH or SPO below to confirm routing.'
      : channel === 'SELF_RESOLVE' && bestGuide
      ? `INEC Operational Guidance: "${bestGuide.title}". Resolve on-site—no SMS escalation required.`
      : bestGuide && bestScore >= 1.5
      ? `Matched "${bestGuide.title}". Routed to ${channel} with ${severity} priority.`
      : `Manually routed by field officer to ${channel}.`;

  return {
    id,
    label,
    channel,
    severity,
    issue_code,
    confidence,
    explanation,
    self_fix_steps:
      bestGuide && bestScore >= 1.5
        ? bestGuide.self_fix_steps
        : ['Review the offline INEC manual tabs below before escalating.'],
    benign_explanations:
      bestGuide && bestScore >= 1.5
        ? bestGuide.benign_explanations
        : ['Report text is too brief or uses local shorthand not yet mapped in the offline vocabulary.'],
    sms_payload,
    human_review_required: true,
    created_at: new Date().toISOString(),
    synced: false,
  };
}