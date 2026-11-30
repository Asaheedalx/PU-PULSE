import { NextRequest, NextResponse } from 'next/server';
import { claimSmsAlert } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const claimedBy = typeof body?.claimed_by === 'string' ? body.claimed_by : 'SUPERVISOR';

    const result = await claimSmsAlert(id, claimedBy);
    if (!result.updated) {
      return NextResponse.json(
        { error: { code: 'ALREADY_CLAIMED', message: 'Alert already claimed or not found.' } },
        { status: 409 }
      );
    }

    return NextResponse.json({ status: 'DISPATCHED', ...result }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'CLAIM_ERROR', message: 'Failed to claim alert.' } },
      { status: 500 }
    );
  }
}