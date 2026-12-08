import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 465,
  secure: Number(process.env.SMTP_PORT || 465) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: 'PU-PULSE — Password Reset Request',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto;">
        <h2 style="color: #059669;">PU-PULSE Password Reset</h2>
        <p>You requested a password reset for your PU-PULSE account.</p>
        <p>Click the button below to set a new password (valid for 30 minutes):</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background: #059669; color: #fff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b;">
          If you did not request this, you can safely ignore this email.
        </p>
      </div>
    `,
  });
}

export async function sendWelcomeEmail(
  to: string,
  username: string,
  roleLabel: string,
  portalUrl: string
) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;

  const safeName = username.replace(/[<>&"']/g, '');
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: 'Welcome to PU-Pulse — Account Created',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #111827;">
        <h2 style="color: #14532D;">Welcome to PU-Pulse, ${safeName}!</h2>
        <p>Your <strong>${roleLabel}</strong> account has been created successfully.</p>
        <p>You can sign in anytime to ask questions grounded in public 2026 electoral guidelines:</p>
        <p style="margin: 24px 0;">
          <a href="${portalUrl}" style="background: #14532D; color: #fff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
            Open PU-Pulse
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b;">
          Independent #AI4Elections Hackathon prototype. Not an official INEC portal.
        </p>
      </div>
    `,
  });
}