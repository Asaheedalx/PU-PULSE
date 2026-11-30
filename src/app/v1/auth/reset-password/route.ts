import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded, hashPassword, logAudit } from '@/lib/db';
import { UserModel } from '@/lib/models';

export async function POST(req: NextRequest) {
  try {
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
    return NextResponse.json({ status: 'ok', message: 'Password updated successfully.' }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: 'RESET_ERROR', message: 'Failed to reset password.' } },
      { status: 500 }
    );
  }
}