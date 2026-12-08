import { NextResponse } from 'next/server';
import { runAnomalyExplainer } from '@/lib/track2-engines';

export async function GET() {
  try {
    const report = runAnomalyExplainer();
    return NextResponse.json(
      {
        ...report,
        disclaimer:
          'Advisory flags for human review only. Does not declare results or allege fraud.',
        timestamp_utc: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'ANOMALY_ERROR', message: 'Failed to run anomaly explainer.' } },
      { status: 500 }
    );
  }
}