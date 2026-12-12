import { NextRequest, NextResponse } from 'next/server';
import { claimSmsAlert, getSmsAlertById, getSmsGatewayNumber } from '@/lib/db';

function toE164(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    return `+234${cleaned.slice(1)}`;
  }
  return cleaned;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const claimedBy = typeof body?.claimed_by === 'string' ? body.claimed_by : 'SUPERVISOR';
    const replyText = typeof body?.reply_text === 'string' ? body.reply_text.trim() : '';
    const sendSms = Boolean(body?.send_sms);

    const existing = await getSmsAlertById(id);
    const result = await claimSmsAlert(id, claimedBy);
    if (!result.updated) {
      return NextResponse.json(
        { error: { code: 'ALREADY_CLAIMED', message: 'Alert already claimed or not found.' } },
        { status: 409 }
      );
    }

    let sms_delivery: {
      attempted: boolean;
      sent: boolean;
      to?: string;
      reason?: string;
    } = { attempted: false, sent: false };

    if (sendSms && replyText) {
      const apiKey = process.env.HTTPSMS_API_KEY;
      const ctx = (existing?.pu_context || {}) as Record<string, unknown>;
      const senderPhone =
        typeof ctx.sender_phone === 'string' && ctx.sender_phone.trim()
          ? toE164(ctx.sender_phone.trim())
          : '';
      const fromRaw =
        process.env.HTTPSMS_FROM_NUMBER ||
        (typeof ctx.gateway_phone === 'string' ? ctx.gateway_phone : '') ||
        (await getSmsGatewayNumber());
      const fromPhone = toE164(fromRaw);

      if (!senderPhone) {
        sms_delivery = {
          attempted: false,
          sent: false,
          reason: 'Logged on Ward Desk (simulated alert — no PO phone number attached).',
        };
      } else if (!apiKey) {
        sms_delivery = {
          attempted: false,
          sent: false,
          to: senderPhone,
          reason: 'Logged on Ward Desk (set HTTPSMS_API_KEY on server to send live SMS replies).',
        };
      } else {
        sms_delivery.attempted = true;
        sms_delivery.to = senderPhone;
        try {
          const smsRes = await fetch('https://api.httpsms.com/v1/messages/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
            },
            body: JSON.stringify({
              from: fromPhone,
              to: senderPhone,
              content: `[PU-Pulse ${existing?.pu_id || 'Ward'}] ${replyText}`,
            }),
          });
          if (smsRes.ok) {
            sms_delivery.sent = true;
          } else {
            const errBody = await smsRes.text().catch(() => '');
            sms_delivery.reason = `Gateway returned ${smsRes.status}: ${errBody.slice(0, 120)}`;
          }
        } catch {
          sms_delivery.reason = 'Could not reach httpSMS API.';
        }
      }
    }

    return NextResponse.json({ status: 'DISPATCHED', ...result, sms_delivery }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'CLAIM_ERROR', message: 'Failed to claim alert.' } },
      { status: 500 }
    );
  }
}