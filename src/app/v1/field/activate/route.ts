import { NextRequest, NextResponse } from 'next/server';
import {
  activateProvisioningCode,
  getDbManual,
  getDbPollingUnitById,
  logAudit,
} from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body?.code || '').trim().toUpperCase();
    const expectedRole =
      typeof body?.expected_role === 'string'
        ? body.expected_role.trim().toUpperCase()
        : '';
    const expectedScopeId =
      typeof body?.expected_scope_id === 'string'
        ? body.expected_scope_id.trim().toUpperCase()
        : '';

    if (!code) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Activation code is required.' } },
        { status: 400 }
      );
    }

    const record = await activateProvisioningCode(code);
    if (!record) {
      return NextResponse.json(
        { error: { code: 'INVALID_CODE', message: 'Invalid or revoked access code.' } },
        { status: 401 }
      );
    }

    // Strict server-side cross-check with zero information disclosure
    const roleMismatch =
      expectedRole && String(record.role || '').trim().toUpperCase() !== expectedRole;
    const scopeMismatch =
      expectedScopeId &&
      String(record.scope_id || '').trim().toUpperCase() !== expectedScopeId;

    if (roleMismatch || scopeMismatch) {
      const genericMessage =
        expectedRole === 'PO'
          ? 'This access code is not valid for the selected Polling Unit.'
          : 'This access code is not valid for the selected role and Ward.';
      return NextResponse.json(
        { error: { code: 'CODE_MISMATCH', message: genericMessage } },
        { status: 401 }
      );
    }

    const pu = record.role === 'PO' ? await getDbPollingUnitById(record.scope_id) : null;
    const manual = await getDbManual();

    await logAudit(record.role, 'CODE_ACTIVATED', record.code, `Scope=${record.scope_id}`);

    return NextResponse.json(
      {
        status: 'activated',
        activation: record,
        polling_unit: pu,
        manual,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'ACTIVATE_ERROR', message: 'Failed to activate code.' } },
      { status: 500 }
    );
  }
}