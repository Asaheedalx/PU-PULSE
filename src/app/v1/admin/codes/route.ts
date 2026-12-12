import { NextRequest, NextResponse } from 'next/server';
import {
  generateProvisioningCode,
  listProvisioningCodes,
  revokeProvisioningCode,
} from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const state = searchParams.get('state') || undefined;
    const lga = searchParams.get('lga') || undefined;
    const codes = await listProvisioningCodes({ state, lga });
    return NextResponse.json({ count: codes.length, codes }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load provisioning codes.' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = body?.role as 'PO' | 'SPO' | 'RATECH';
    const scope_id = typeof body?.scope_id === 'string' ? body.scope_id : '';
    const issued_by = typeof body?.issued_by === 'string' ? body.issued_by : 'LGA_ICT';
    const state = typeof body?.state === 'string' ? body.state : '';
    const lga = typeof body?.lga === 'string' ? body.lga : '';
    const cluster_pu_ids = Array.isArray(body?.cluster_pu_ids) ? body.cluster_pu_ids : undefined;

    if (!role || !scope_id) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'role and scope_id are required.' } },
        { status: 400 }
      );
    }

    const issuerUpper = issued_by.trim().toUpperCase();
    if ((role === 'RATECH' || role === 'SPO') && !issuerUpper.includes('LGA_ICT')) {
      return NextResponse.json(
        {
          error: {
            code: 'FORBIDDEN_ROLE',
            message: 'Only LGA ICT officers can issue Ward Access Codes (RATECH/SPO).',
          },
        },
        { status: 403 }
      );
    }

    if (role === 'PO' && !issuerUpper.startsWith('RATECH')) {
      return NextResponse.json(
        {
          error: {
            code: 'FORBIDDEN_ROLE',
            message: 'Only Ward RATECH officers can issue Polling Unit Access Codes.',
          },
        },
        { status: 403 }
      );
    }

    const created = await generateProvisioningCode({
      role,
      scope_id,
      state,
      lga,
      cluster_pu_ids,
      issued_by,
    });
    return NextResponse.json({ status: 'created', ...created }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'CODE_GEN_ERROR', message: 'Failed to generate provisioning code.' } },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const code = typeof body?.code === 'string' ? body.code : '';
    const actorRole = typeof body?.actorRole === 'string' ? body.actorRole : 'LGA_ICT';

    if (!code) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'code is required.' } },
        { status: 400 }
      );
    }

    await revokeProvisioningCode(code, actorRole);
    return NextResponse.json({ status: 'revoked', code }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'REVOKE_ERROR', message: 'Failed to revoke code.' } },
      { status: 500 }
    );
  }
}