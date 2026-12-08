import { NextRequest, NextResponse } from 'next/server';
import { getDbPollingUnits } from '@/lib/db';
import { loadLogisticsArtifact, scorePuLogisticsRisk } from '@/lib/logistics-ml';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const state = searchParams.get('state');
    const limit = Math.min(Number(searchParams.get('limit') || 25), 100);

    const units = await getDbPollingUnits();
    const filtered = state
      ? units.filter((u) => u.state.toLowerCase() === state.toLowerCase())
      : units;

    const scored = filtered
      .map((pu) => ({
        pu_id: pu.pu_id,
        state: pu.state,
        lga: pu.lga,
        ward: pu.ward,
        registered_voters: pu.registered_voters,
        distance_to_lga_hq_km: pu.distance_to_lga_hq_km,
        network_coverage: pu.network_coverage,
        ...scorePuLogisticsRisk(pu),
      }))
      .sort((a, b) => b.risk_probability - a.risk_probability);

    const artifact = loadLogisticsArtifact();
    const topPriority = scored.slice(0, limit);

    return NextResponse.json(
      {
        model: artifact?.model_type || 'fallback',
        evaluation_metrics: artifact?.metrics || null,
        total_evaluated: scored.length,
        high_risk_count: scored.filter((s) => s.risk_tier === 'HIGH').length,
        predictions: topPriority,
        top_priority_pus: topPriority,
        timestamp_utc: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'LOGISTICS_ERROR', message: 'Failed to run logistics delay model.' } },
      { status: 500 }
    );
  }
}