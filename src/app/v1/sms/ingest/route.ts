import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAndDecodeSms } from '@/lib/track2-engines';
import { getActiveHmacSecretsForPu, getDbPollingUnitById, saveSmsAlert } from '@/lib/db';

function normalizeSmsPayload(input: string): string {
  const trimmed = input.trim();
  const idx = trimmed.indexOf('POP|');
  if (idx === -1) return trimmed;
  const fromPop = trimmed.slice(idx);
  const firstLine = fromPop.split(/\r?\n/)[0].trim();
  if (firstLine.split('|').length >= 6) return firstLine;
  return fromPop.replace(/\r?\n/g, ' ').trim();
}

async function extractSmsFromRequest(req: NextRequest): Promise<string> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const keys = ['sms', 'text', 'message', 'body', 'Body', 'content', 'msg', 'payload'];

  if (contentType.includes('application/json')) {
    const data = await req.json();
    if (typeof data === 'string') return normalizeSmsPayload(data);
    for (const k of keys) {
      if (typeof data?.[k] === 'string' && data[k].trim()) {
        return normalizeSmsPayload(data[k]);
      }
    }
    return '';
  }

  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const form = await req.formData();
    for (const k of keys) {
      const val = form.get(k);
      if (typeof val === 'string' && val.trim()) {
        return normalizeSmsPayload(val);
      }
    }
    return '';
  }

  const rawText = await req.text();
  if (!rawText.trim()) return '';
  try {
    const parsed = JSON.parse(rawText);
    for (const k of keys) {
      if (typeof parsed?.[k] === 'string' && parsed[k].trim()) {
        return normalizeSmsPayload(parsed[k]);
      }
    }
  } catch {}

  return normalizeSmsPayload(rawText);
}

function verifyWithPerPuSecret(sms: string, secrets: string[]): boolean {
  const parts = sms.trim().split('|');
  if (parts.length < 6) return false;
  const sig = parts[parts.length - 1];
  const payload = parts.slice(0, -1).join('|');

  return secrets.some((secret) => {
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
    return expected === sig.toUpperCase();
  });
}

export async function POST(req: NextRequest) {
  try {
    const sms = await extractSmsFromRequest(req);

    if (!sms) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Field "sms" is required.' } },
        { status: 400 }
      );
    }

    const parts = sms.split('|');
    const puId = parts[1] || '';
    const secrets = await getActiveHmacSecretsForPu(puId);

    const perPuValid = verifyWithPerPuSecret(sms, secrets);
    const result = verifyAndDecodeSms(sms);

    if (!perPuValid && !result.valid) {
      return NextResponse.json(
        { valid: false, error: { code: 'INVALID_HMAC', message: 'Invalid or revoked PU HMAC signature.' } },
        { status: 400 }
      );
    }

    if (!result.decoded) {
      return NextResponse.json(result, { status: 400 });
    }

    const puDoc = await getDbPollingUnitById(result.decoded.pu_id);
    const saved = await saveSmsAlert({
      ...result.decoded,
      state: puDoc?.state || result.decoded.pu_context?.state || null,
      lga: puDoc?.lga || result.decoded.pu_context?.lga || null,
      ward: puDoc?.ward || result.decoded.pu_context?.ward || null,
      raw_sms: sms,
    });

    return NextResponse.json(
      { valid: true, human_review_required: true, decoded: saved },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'SMS_INGEST_ERROR', message: 'Unable to parse or save SMS payload.' } },
      { status: 500 }
    );
  }
}