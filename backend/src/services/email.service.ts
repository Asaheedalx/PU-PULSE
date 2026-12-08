import { env } from '../config/env';
import { UserRole } from '../constants/roles';

interface SendEmailParams {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}

export interface EmailDispatchResult {
  delivered: boolean;
  provider: 'brevo' | 'console-fallback';
  messageId?: string;
}

async function sendViaBrevo(params: SendEmailParams): Promise<EmailDispatchResult> {
  const apiKey = env.BREVO_API_KEY?.trim();

  if (!apiKey || apiKey.startsWith('xkeysib-your-')) {
    console.log('\n================ [DEV EMAIL FALLBACK — BREVO NOT CONFIGURED] ================');
    console.log(`To:      ${params.toName ? `${params.toName} <${params.toEmail}>` : params.toEmail}`);
    console.log(`Subject: ${params.subject}`);
    console.log(`Body:\n${params.textContent}`);
    console.log('=============================================================================\n');
    return { delivered: false, provider: 'console-fallback' };
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: env.BREVO_SENDER_NAME,
        email: env.BREVO_SENDER_EMAIL,
      },
      to: [
        {
          email: params.toEmail,
          ...(params.toName ? { name: params.toName } : {}),
        },
      ],
      subject: params.subject,
      htmlContent: params.htmlContent,
      textContent: params.textContent,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo email delivery failed (${response.status}): ${errorBody}`);
  }

  const data = (await response.json()) as { messageId?: string };
  return {
    delivered: true,
    provider: 'brevo',
    messageId: data.messageId,
  };
}

export async function sendInvitationEmail(options: {
  toEmail: string;
  fullName?: string;
  role: UserRole;
  wardCode?: string;
  inviteToken: string;
  expiresAt: Date;
}): Promise<EmailDispatchResult> {
  const inviteUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/accept-invite?token=${encodeURIComponent(
    options.inviteToken
  )}`;

  const greeting = options.fullName ? `Hello ${options.fullName},` : 'Hello,';
  const wardLine = options.wardCode ? `Assigned Ward: ${options.wardCode}` : '';

  const textContent = [
    greeting,
    '',
    `You have been invited to join PO-Pulse as ${options.role}.`,
    wardLine,
    '',
    'Complete your Training Mode account setup using the link below:',
    inviteUrl,
    '',
    `Invite Token: ${options.inviteToken}`,
    `This invitation expires on ${options.expiresAt.toUTCString()}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
      <h2 style="color: #059669;">PO-Pulse Electoral Operations Invitation</h2>
      <p>${greeting}</p>
      <p>You have been invited to join <strong>PO-Pulse</strong> with the role: <strong>${options.role}</strong>.</p>
      ${options.wardCode ? `<p><strong>Assigned Ward:</strong> ${options.wardCode}</p>` : ''}
      <p>Use the button below to set your password and activate your Training Mode account:</p>
      <p style="margin: 24px 0;">
        <a href="${inviteUrl}" style="background-color: #059669; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Accept Invitation
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">Or copy this link: <br/><code>${inviteUrl}</code></p>
      <p style="font-size: 12px; color: #64748b;">This invitation expires on ${options.expiresAt.toUTCString()}.</p>
    </div>
  `;

  return sendViaBrevo({
    toEmail: options.toEmail,
    toName: options.fullName,
    subject: `PO-Pulse Invitation — ${options.role} Access`,
    htmlContent,
    textContent,
  });
}

export async function sendActivationCodeEmail(options: {
  toEmail: string;
  agentLabel?: string;
  puId: string;
  wardCode: string;
  plainCode: string;
  expiresAt: Date;
}): Promise<EmailDispatchResult> {
  const greeting = options.agentLabel ? `Hello ${options.agentLabel},` : 'Hello Polling Agent,';

  const textContent = [
    greeting,
    '',
    'Your one-time Election Day Polling Unit activation code has been issued:',
    '',
    `Polling Unit:    ${options.puId}`,
    `Ward:            ${options.wardCode}`,
    `Activation Code: ${options.plainCode}`,
    '',
    'Enter this code on the PO-Pulse Field App (/field) on Election Day to lock your device to this Polling Unit.',
    'Note: This code can only be used ONCE.',
    `Expires: ${options.expiresAt.toUTCString()}`,
  ].join('\n');

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
      <h2 style="color: #059669;">PO-Pulse Election Day Activation Code</h2>
      <p>${greeting}</p>
      <p>Your one-time Election Day Polling Unit activation code is ready:</p>
      <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Polling Unit:</strong> ${options.puId}</p>
        <p style="margin: 4px 0;"><strong>Ward:</strong> ${options.wardCode}</p>
        <p style="margin: 12px 0 4px; font-size: 22px; font-family: monospace; letter-spacing: 2px; color: #059669;"><strong>${options.plainCode}</strong></p>
      </div>
      <p style="font-size: 13px; color: #475569;">Enter this code on the PO-Pulse Field App to map and lock your device. This code is strictly single-use and expires on ${options.expiresAt.toUTCString()}.</p>
    </div>
  `;

  return sendViaBrevo({
    toEmail: options.toEmail,
    toName: options.agentLabel,
    subject: `PO-Pulse Election Day Code — ${options.puId}`,
    htmlContent,
    textContent,
  });
}

