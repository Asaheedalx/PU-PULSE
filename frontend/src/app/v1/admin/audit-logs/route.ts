import { NextResponse } from 'next/server';
import { listAuditLogs } from '@/lib/db';

const NOISY_ACTION_PATTERN =
  /REGISTER|SIGNUP|LOGIN|CODE_CREATED|CODE_ISSUED|PROVISIONING_CREATED|FIELD_ACTIVATED|PU_ACTIVATED/i;

export async function GET() {
  try {
    const rawLogs = await listAuditLogs(200);
    const logs = rawLogs
      .filter((entry: any) => !NOISY_ACTION_PATTERN.test(String(entry.action || '')))
      .slice(0, 100);

    return NextResponse.json({ count: logs.length, logs }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load audit logs.' } },
      { status: 500 }
    );
  }
}