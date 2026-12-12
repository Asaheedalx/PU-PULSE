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

interface ExtractedSms {
  sms: string;
  senderPhone: string | null;
  gatewayPhone: string | null;
  isHttpSmsWebhook: boolean;
  ignoreReason?: string;
}

async function extractSmsFromRequest(req: NextRequest): Promise<ExtractedSms> {
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const eventType = (req.headers.get('x-event-type') || '').trim();
  const isHttpSmsWebhook = Boolean(eventType);

  // Ignore non-received httpSMS events (e.g. sent, delivered, heartbeat) with 200 OK
  if (isHttpSmsWebhook && eventType !== 'message.phone.received') {
    return {
      sms: '',
      senderPhone: null,
      gatewayPhone: null,
      isHttpSmsWebhook: true,
      ignoreReason: `Ignored event ${eventType}`,
    };
  }

  const keys = ['sms', 'text', 'message', 'body', 'Body', 'content', 'msg', 'payload'];

  if (contentType.includes('application/json')) {
    const data = await req.json();

    // httpSMS CloudEvent format: { data: { content, contact, owner } }
    if (data?.data && typeof data.data === 'object' && typeof data.data.content === 'string') {
      const rawContent = data.data.content.trim();
      const senderPhone =
        typeof data.data.contact === 'string' ? data.data.contact.trim() : null;
      const gatewayPhone =
        typeof data.data.owner === 'string' ? data.data.owner.trim() : null;
      return {
        sms: normalizeSmsPayload(rawContent),
        senderPhone,
        gatewayPhone,
        isHttpSmsWebhook: true,
      };
    }

    if (typeof data === 'string') {
      return {
        sms: normalizeSmsPayload(data),
        senderPhone: null,
        gatewayPhone: null,
        isHttpSmsWebhook,
      };
    }

    const senderPhone =
      typeof data?.from === 'string'
        ? data.from.trim()
        : typeof data?.sender === 'string'
        ? data.sender.trim()
        : typeof data?.contact === 'string'
        ? data.contact.trim()
        : null;

    for (const k of keys) {
      if (typeof data?.[k] === 'string' && data[k].trim()) {
        return {
          sms: normalizeSmsPayload(data[k]),
          senderPhone,
          gatewayPhone: null,
          isHttpSmsWebhook,
        };
      }
    }
    return { sms: '', senderPhone, gatewayPhone: null, isHttpSmsWebhook };
  }

  if (
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data')
  ) {
    const form = await req.formData();
    const senderRaw = form.get('From') || form.get('from') || form.get('sender');
    const senderPhone = typeof senderRaw === 'string' ? senderRaw.trim() : null;
    for (const k of keys) {
      const val = form.get(k);
      if (typeof val === 'string' && val.trim()) {
        return {
          sms: normalizeSmsPayload(val),
          senderPhone,
          gatewayPhone: null,
          isHttpSmsWebhook,
        };
      }
    }
    return { sms: '', senderPhone, gatewayPhone: null, isHttpSmsWebhook };
  }

  const rawText = await req.text();
  if (!rawText.trim()) {
    return { sms: '', senderPhone: null, gatewayPhone: null, isHttpSmsWebhook };
  }
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.data?.content) {
      return {
        sms: normalizeSmsPayload(String(parsed.data.content)),
        senderPhone: parsed.data.contact ? String(parsed.data.contact).trim() : null,
        gatewayPhone: parsed.data.owner ? String(parsed.data.owner).trim() : null,
        isHttpSmsWebhook: true,
      };
    }
    for (const k of keys) {
      if (typeof parsed?.[k] === 'string' && parsed[k].trim()) {
        return {
          sms: normalizeSmsPayload(parsed[k]),
          senderPhone: null,
          gatewayPhone: null,
          isHttpSmsWebhook,
        };
      }
    }
  } catch {}

  return {
    sms: normalizeSmsPayload(rawText),
    senderPhone: null,
    gatewayPhone: null,
    isHttpSmsWebhook,
  };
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
    const { sms, senderPhone, gatewayPhone, isHttpSmsWebhook, ignoreReason } =
      await extractSmsFromRequest(req);

    if (ignoreReason) {
      return NextResponse.json({ status: 'ignored', reason: ignoreReason }, { status: 200 });
    }

    if (!sms) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Field "sms" is required.' } },
        { status: isHttpSmsWebhook ? 200 : 400 }
      );
    }

    // Ignore normal personal texts arriving on the demo Android gateway phone
    if (isHttpSmsWebhook && !sms.startsWith('POP|')) {
      return NextResponse.json(
        { status: 'ignored', reason: 'Non-PU-Pulse SMS message.' },
        { status: 200 }
      );
    }

    const parts = sms.split('|');
    const puId = parts[1] || '';
    const secrets = await getActiveHmacSecretsForPu(puId);

    const perPuValid = verifyWithPerPuSecret(sms, secrets);
    const result = verifyAndDecodeSms(sms);

    if (!perPuValid && !result.valid) {
      return NextResponse.json(
        {
          valid: false,
          error: { code: 'INVALID_HMAC', message: 'Invalid or revoked PU HMAC signature.' },
        },
        { status: 400 }
      );
    }

    if (!result.decoded) {
      return NextResponse.json(result, { status: 400 });
    }

    const puDoc = await getDbPollingUnitById(result.decoded.pu_id);
    const enrichedContext: Record<string, unknown> = {
      ...(result.decoded.pu_context || {}),
      ...(senderPhone ? { sender_phone: senderPhone } : {}),
      ...(gatewayPhone ? { gateway_phone: gatewayPhone } : {}),
    };

    const saved = await saveSmsAlert({
      ...result.decoded,
      pu_context: enrichedContext,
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