import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, hashPassword, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!email || !username || password.length < 6) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Email, username, and password (6+ chars) are required.' } },
        { status: 400 }
      );
    }

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        { error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' } },
        { status: 409 }
      );
    }

    const user = await UserModel.create({
      email,
      username,
      password_hash: hashPassword(password),
      role: 'TRAINEE',
    });

    await logAudit('TRAINEE', 'USER_REGISTERED', email, `Training/Civic account created (${username})`);

    return NextResponse.json(
      {
        user: {
          id: String(user._id),
          email: user.email,
          username: user.username,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'REGISTER_ERROR', message: 'Failed to create account.' } },
      { status: 500 }
    );
  }
}