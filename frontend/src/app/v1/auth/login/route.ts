import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, verifyPassword } from '@/lib/db';
import { UserModel } from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!email || !password) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Email and password are required.' } },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000);
    const emailLimit = checkRateLimit(`login:email:${email}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait and try again.' } },
        { status: 429, headers: { 'Retry-After': String(retry) } }
      );
    }

    const user: any = await UserModel.findOne({ email }).lean();
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        user: {
          id: String(user._id),
          email: user.email,
          username: user.username,
          role: user.role,
          assigned_state: user.assigned_state || null,
          assigned_lga: user.assigned_lga || null,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'LOGIN_ERROR', message: 'Login failed.' } },
      { status: 500 }
    );
  }
}