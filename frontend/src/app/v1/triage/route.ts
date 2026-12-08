import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDbPollingUnitById } from '@/lib/db';
import { getPollingUnitById as getCsvPollingUnitById } from '@/lib/data-loader';
import { classifyIncident } from '@/lib/triage-engine';
import { Track2ApiResponse } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const puId = typeof body?.pu_id === 'string' ? body.pu_id.trim() : '';

    if (!text || text.length > 2000) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_INPUT',
            message: 'Field "text" is required and must be between 1 and 2,000 characters.',
          },
        },
        { status: 400 }
      );
    }

    let puContext = null;
if (puId) {
  try {
    puContext = await getDbPollingUnitById(puId);
  } catch {
    puContext = getCsvPollingUnitById(puId);
  }
}
    const result = classifyIncident(text, puContext);

    const response: Track2ApiResponse = {
      id: `inc_${crypto.randomBytes(4).toString('hex')}`,
      label: result.label,
      confidence: result.confidence,
      explanation: result.explanation,
      human_review_required: true,
      routing: {
        channel: result.channel,
        severity: result.severity,
        issue_code: result.issue_code,
        sms_payload: result.sms_payload,
        sms_length: result.sms_payload.length,
        benign_explanations: result.benign_explanations,
        pu_context: puContext,
      },
      timestamp_utc: new Date().toISOString(),
    };

    return NextResponse.json(response, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'SERVER_ERROR',
          message: 'Unable to process triage request. Ensure valid JSON payload.',
        },
      },
      { status: 500 }
    );
  }
}