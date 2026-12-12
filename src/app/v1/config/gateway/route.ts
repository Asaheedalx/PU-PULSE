import { NextRequest, NextResponse } from 'next/server';
import { getSmsGatewayNumber, setSmsGatewayNumber } from '@/lib/db';

export async function GET() {
  try {
    const gateway_number = await getSmsGatewayNumber();
    return NextResponse.json(
      {
        gateway_number,
        outbound_sms_configured: Boolean(process.env.HTTPSMS_API_KEY),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        gateway_number: process.env.NEXT_PUBLIC_SMS_GATEWAY_NUMBER || '+2348167022896',
        outbound_sms_configured: Boolean(process.env.HTTPSMS_API_KEY),
      },
      { status: 200 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const actorRole = String(body?.actorRole || '').trim().toUpperCase();
    const rawNumber = String(body?.gateway_number || '').trim();
    const cleaned = rawNumber.replace(/[^\d+]/g, '');

    if (actorRole !== 'SUPER_ADMIN') {
      return NextResponse.json(
        {
          error: {
            code: 'FORBIDDEN',
            message: 'Only National ICT (Super Admin) can update the official SMS Gateway number.',
          },
        },
        { status: 403 }
      );
    }

    if (!cleaned || cleaned.length < 4 || cleaned.length > 16) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_NUMBER',
            message: 'Enter a valid phone number (e.g. +2348167022896) or shortcode (e.g. 32123).',
          },
        },
        { status: 400 }
      );
    }

    const saved = await setSmsGatewayNumber(cleaned, actorRole);
    return NextResponse.json(
      {
        status: 'updated',
        gateway_number: saved,
        outbound_sms_configured: Boolean(process.env.HTTPSMS_API_KEY),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'CONFIG_ERROR', message: 'Failed to update SMS gateway number.' } },
      { status: 500 }
    );
  }
}