import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, hashPassword, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const state = searchParams.get('state');
    const query: Record<string, unknown> = { role: { $in: ['SUPER_ADMIN', 'STATE_ICT', 'LGA_ICT'] } };
    if (state) query.assigned_state = state;

    const users = await UserModel.find(query)
      .select('-password_hash -reset_token -reset_token_expires')
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json(
      {
        count: users.length,
        users: users.map((u: any) => ({
          id: String(u._id),
          email: u.email,
          username: u.username,
          role: u.role,
          assigned_state: u.assigned_state || null,
          assigned_lga: u.assigned_lga || null,
          created_at: u.createdAt,
        })),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'DB_ERROR', message: 'Failed to load admin users.' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const actorRole = String(body?.actorRole || 'SUPER_ADMIN');
    const email = String(body?.email || '').trim().toLowerCase();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');
    const role = body?.role as 'STATE_ICT' | 'LGA_ICT';
    const assigned_state = body?.assigned_state ? String(body.assigned_state) : null;
    const assigned_lga = body?.assigned_lga ? String(body.assigned_lga) : null;

    if (!email || !username || password.length < 6 || !role) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Email, username, password (6+ chars), and role are required.' } },
        { status: 400 }
      );
    }

    if (actorRole === 'STATE_ICT' && role !== 'LGA_ICT') {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN', message: 'State ICT can only create LGA ICT accounts.' } },
        { status: 403 }
      );
    }

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        { error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' } },
        { status: 409 }
      );
    }

    const created = await UserModel.create({
      email,
      username,
      password_hash: hashPassword(password),
      role,
      assigned_state,
      assigned_lga: role === 'LGA_ICT' ? assigned_lga : null,
    });

    await logAudit(
      actorRole,
      'ADMIN_CREATED',
      email,
      `Role=${role}, State=${assigned_state || 'ALL'}, LGA=${assigned_lga || 'ALL'}`
    );

    return NextResponse.json(
      {
        status: 'created',
        user: {
          id: String(created._id),
          email: created.email,
          username: created.username,
          role: created.role,
          assigned_state: created.assigned_state,
          assigned_lga: created.assigned_lga,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'ADMIN_CREATE_ERROR', message: 'Failed to create admin user.' } },
      { status: 500 }
    );
  }
}