import { NextRequest, NextResponse } from 'next/server';
import { getDbPollingUnits, ingestPollingUnitsCsv } from '@/lib/db';

export async function GET() {
  try {
    const units = await getDbPollingUnits();
    return NextResponse.json({ count: units.length, units }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load polling units.' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const csvText = typeof body?.csvText === 'string' ? body.csvText : '';
    const actorRole = typeof body?.actorRole === 'string' ? body.actorRole : 'STATE_ICT';

    if (!csvText.trim()) {
      return NextResponse.json(
        { error: { code: 'INVALID_CSV', message: 'CSV text is required.' } },
        { status: 400 }
      );
    }

    const imported = await ingestPollingUnitsCsv(csvText, actorRole);
    return NextResponse.json({ status: 'ok', imported }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'CSV_INGEST_ERROR', message: 'Failed to parse or store CSV.' } },
      { status: 500 }
    );
  }
}