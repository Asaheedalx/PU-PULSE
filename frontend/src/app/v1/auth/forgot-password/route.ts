import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';
import { sendPasswordResetEmail } from '@/lib/mailer';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const email = String(body?.email || '').trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Email is required.' } },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`forgot:ip:${ip}`, 5, 15 * 60 * 1000);
    const emailLimit = checkRateLimit(`forgot:email:${email}`, 3, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
      return NextResponse.json(
        { error: { code: 'RATE_LIMITED', message: 'Too many reset requests. Please try again later.' } },
        { status: 429, headers: { 'Retry-After': String(retry) } }
      );
    }

    const user: any = await UserModel.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(24).toString('hex');
      user.reset_token = token;
      user.reset_token_expires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();

      const appUrl = (
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
          : '') ||
        (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
        req.nextUrl.origin
      ).replace(/\/+$/, '');
      const resetUrl = `${appUrl}/reset-password?token=${token}`;
      await sendPasswordResetEmail(email, resetUrl);
      await logAudit('AUTH', 'PASSWORD_RESET_SENT', email, 'SMTP reset link dispatched');
    }

    return NextResponse.json(
      { status: 'ok', message: 'If that email exists, a password reset link has been sent.' },
      { status: 200 }
    );
  } catch (err) {
    console.error('SMTP Error:', err);
    return NextResponse.json(
      { error: { code: 'SMTP_ERROR', message: 'Failed to send reset email. Check SMTP settings in .env.local.' } },
      { status: 500 }
    );
  }
}