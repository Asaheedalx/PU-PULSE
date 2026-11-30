import { NextResponse } from 'next/server';
import { listAuditLogs } from '@/lib/db';

export async function GET() {
  try {
    const logs = await listAuditLogs(100);
    return NextResponse.json({ count: logs.length, logs }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load audit logs.' } },
      { status: 500 }
    );
  }
}