import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, hashPassword, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`reset:ip:${ip}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait and try again.' } },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
      );
    }

    await ensureSeeded();
    const body = await req.json();
    const token = String(body?.token || '').trim();
    const newPassword = String(body?.password || '');

    if (!token || newPassword.length < 6) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Valid token and password (6+ chars) are required.' } },
        { status: 400 }
      );
    }

    const user: any = await UserModel.findOne({
      reset_token: token,
      reset_token_expires: { $gt: new Date() },
    });

    if (!user) {
      return NextResponse.json(
        { error: { code: 'INVALID_TOKEN', message: 'Reset link is invalid or has expired.' } },
        { status: 400 }
      );
    }

    user.password_hash = hashPassword(newPassword);
    user.reset_token = null;
    user.reset_token_expires = null;
    await user.save();

    await logAudit('AUTH', 'PASSWORD_RESET_COMPLETED', user.email, 'Password updated via reset token');
    const isAdmin = ['SUPER_ADMIN', 'STATE_ICT', 'LGA_ICT'].includes(String(user.role || ''));
    return NextResponse.json(
      {
        status: 'ok',
        message: 'Password updated successfully.',
        redirect_to: isAdmin ? '/admin' : '/guide',
        portal_label: isAdmin ? 'Sign In to Operations Portal' : 'Continue to Sign In',
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: { code: 'RESET_ERROR', message: 'Failed to reset password.' } },
      { status: 500 }
    );
  }
}