import { NextResponse } from 'next/server';
import { listSmsAlerts } from '@/lib/db';

export async function GET() {
  try {
    const alerts = await listSmsAlerts();
    return NextResponse.json({ count: alerts.length, alerts }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load alerts from MongoDB.' } },
      { status: 500 }
    );
  }
}