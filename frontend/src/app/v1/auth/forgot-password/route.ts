import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';
import { sendPasswordResetEmail } from '@/lib/mailer';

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

    const user: any = await UserModel.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(24).toString('hex');
      user.reset_token = token;
      user.reset_token_expires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:8000';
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