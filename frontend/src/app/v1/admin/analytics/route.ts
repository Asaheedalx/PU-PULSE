import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded } from '@/lib/db';
import { SmsAlertModel, UserModel } from '@/lib/models';

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const state = searchParams.get('state');
    const lga = searchParams.get('lga');

    const match: Record<string, unknown> = {};
    if (state) match.state = state;
    if (lga) match.lga = lga;

    const [alerts, traineeCount, voterCount] = await Promise.all([
      SmsAlertModel.find(match).lean(),
      UserModel.countDocuments({ role: 'TRAINEE' }),
      UserModel.countDocuments({ role: 'VOTER' }),
    ]);

    const total_alerts = alerts.length;
    const dispatched_count = alerts.filter((a: any) => a.status === 'DISPATCHED').length;
    const ratech_count = alerts.filter((a: any) => a.channel === 'RATECH').length;
    const spo_count = alerts.filter((a: any) => a.channel === 'SPO').length;

    // Group by Ward
    const wardMap: Record<
      string,
      { ward: string; state: string; lga: string; total: number; ratech: number; spo: number; dispatched: number }
    > = {};

    for (const a of alerts as any[]) {
      const w = a.ward || 'Unknown Ward';
      if (!wardMap[w]) {
        wardMap[w] = {
          ward: w,
          state: a.state || '',
          lga: a.lga || '',
          total: 0,
          ratech: 0,
          spo: 0,
          dispatched: 0,
        };
      }
      wardMap[w].total += 1;
      if (a.channel === 'RATECH') wardMap[w].ratech += 1;
      if (a.channel === 'SPO') wardMap[w].spo += 1;
      if (a.status === 'DISPATCHED') wardMap[w].dispatched += 1;
    }

    return NextResponse.json(
      {
        scope: { state: state || 'NATIONAL', lga: lga || 'ALL' },
        summary: {
          total_alerts,
          dispatched_count,
          open_count: total_alerts - dispatched_count,
          ratech_count,
          spo_count,
          trainee_signups: traineeCount,
          voter_signups: voterCount,
        },
        by_ward: Object.values(wardMap).sort((a, b) => b.total - a.total),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'ANALYTICS_ERROR', message: 'Failed to compute analytics.' } },
      { status: 500 }
    );
  }
}