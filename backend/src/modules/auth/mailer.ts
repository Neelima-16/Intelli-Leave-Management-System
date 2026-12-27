import crypto from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

let cachedTransport: Transporter | null = null;
let cachedKey = '';

function getTransport(cfg: SmtpConfig): Transporter {
  const passHash = crypto.createHash('sha256').update(cfg.pass).digest('hex');
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${passHash}`;
  if (cachedTransport && cachedKey === key) return cachedTransport;
  cachedTransport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });
  cachedKey = key;
  return cachedTransport;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailLayout(params: {
  title: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const title = escapeHtml(params.title);
  const footer = escapeHtml(
    params.footerNote || 'MIC College of Technology · Intelli Leave Management System'
  );
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:#0a4174;padding:20px 24px;">
        <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#bae6fd;font-weight:600;">Intelli Leave</div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#ffffff;font-weight:700;">${title}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:14px;line-height:1.6;color:#1e293b;">
        ${params.bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        ${footer}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function statusBadgeColor(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('approved') || s.includes('accepted')) return '#15803d';
  if (s.includes('rejected') || s.includes('declined') || s.includes('cancelled')) return '#b91c1c';
  if (s.includes('returned')) return '#b45309';
  return '#0a4174';
}

export function buildOtpResetEmail(params: {
  otp: string;
  expiresInMinutes: number;
}): RenderedEmail {
  const otp = escapeHtml(params.otp);
  const mins = params.expiresInMinutes;
  return {
    subject: 'Intelli Leave — Password Reset OTP',
    text: `Your password reset OTP is ${params.otp}. It expires in ${mins} minutes. Do not share this code with anyone. If you did not request this, you can safely ignore this email.`,
    html: renderEmailLayout({
      title: 'Password Reset Verification',
      bodyHtml: `
        <p style="margin:0 0 16px;">Use the one-time verification code below to reset your Intelli Leave password:</p>
        <div style="margin:16px 0;padding:18px;text-align:center;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:8px;color:#0a4174;">${otp}</div>
        <p style="margin:16px 0 8px;">This code expires in <strong>${mins} minutes</strong>.</p>
        <p style="margin:0;color:#475569;font-size:13px;">Do not share this code with anyone. If you did not request a password reset, you can safely ignore this email.</p>
      `,
    }),
  };
}

export function buildLeaveStatusEmail(params: {
  leaveId: string;
  facultyName: string;
  leaveType: string;
  leaveDate: string;
  status: string;
  actorName?: string;
  remarks?: string;
}): RenderedEmail {
  const color = statusBadgeColor(params.status);
  const remarksText = params.remarks?.trim();
  return {
    subject: `Intelli Leave — ${params.leaveId}: ${params.status}`,
    text: [
      `Leave Application: ${params.leaveId}`,
      `Faculty: ${params.facultyName}`,
      `Type: ${params.leaveType}`,
      `Date: ${params.leaveDate}`,
      `Status: ${params.status}`,
      params.actorName ? `Updated By: ${params.actorName}` : '',
      remarksText ? `Remarks: ${remarksText}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    html: renderEmailLayout({
      title: `Leave Update — ${params.leaveId}`,
      bodyHtml: `
        <p style="margin:0 0 16px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${color};color:#ffffff;font-size:12px;font-weight:600;">${escapeHtml(params.status)}</span>
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;color:#64748b;width:130px;">Application ID</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(params.leaveId)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Faculty</td><td style="padding:6px 0;">${escapeHtml(params.facultyName)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Leave Type</td><td style="padding:6px 0;">${escapeHtml(params.leaveType)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Leave Date</td><td style="padding:6px 0;">${escapeHtml(params.leaveDate)}</td></tr>
          ${params.actorName ? `<tr><td style="padding:6px 0;color:#64748b;">Updated By</td><td style="padding:6px 0;">${escapeHtml(params.actorName)}</td></tr>` : ''}
        </table>
        ${remarksText ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border-left:3px solid ${color};border-radius:4px;"><div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:4px;">Remarks</div><div>${escapeHtml(remarksText)}</div></div>` : ''}
      `,
    }),
  };
}

export function buildCoverUpdateEmail(params: {
  requesterName: string;
  substituteName: string;
  subject: string;
  className: string;
  leaveDate: string;
  timeRange: string;
  status: string;
}): RenderedEmail {
  const color = statusBadgeColor(params.status);
  return {
    subject: `Intelli Leave — Class Cover ${params.status}: ${params.subject} (${params.leaveDate})`,
    text: [
      `Class Cover Status: ${params.status}`,
      `Subject: ${params.subject}`,
      `Class/Section: ${params.className}`,
      `Date & Time: ${params.leaveDate} (${params.timeRange})`,
      `Requester: ${params.requesterName}`,
      `Substitute: ${params.substituteName}`,
    ].join('\n'),
    html: renderEmailLayout({
      title: `Class Cover ${params.status}`,
      bodyHtml: `
        <p style="margin:0 0 16px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${color};color:#ffffff;font-size:12px;font-weight:600;">${escapeHtml(params.status)}</span>
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;color:#64748b;width:130px;">Subject</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(params.subject)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Section</td><td style="padding:6px 0;">${escapeHtml(params.className)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Date &amp; Time</td><td style="padding:6px 0;">${escapeHtml(params.leaveDate)} (${escapeHtml(params.timeRange)})</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Requested By</td><td style="padding:6px 0;">${escapeHtml(params.requesterName)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Substitute</td><td style="padding:6px 0;">${escapeHtml(params.substituteName)}</td></tr>
        </table>
      `,
    }),
  };
}

export async function sendInstitutionalEmail(params: {
  to: string;
  email: RenderedEmail;
  config?: SmtpConfig;
  transport?: Pick<Transporter, 'sendMail'>;
}): Promise<{ delivered: 'smtp' | 'skipped' }> {
  const cfg: SmtpConfig = params.config ?? {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
  };

  if (!cfg.host.trim()) {
    return { delivered: 'skipped' };
  }

  try {
    const transporter = params.transport ?? getTransport(cfg);
    await transporter.sendMail({
      from: cfg.from,
      to: params.to,
      subject: params.email.subject,
      text: params.email.text,
      html: params.email.html,
    });
    return { delivered: 'smtp' };
  } catch (err) {
    console.warn('[MAILER] failed to send email:', err instanceof Error ? err.message : err);
    return { delivered: 'skipped' };
  }
}

export async function sendOtpEmail(params: {
  to: string;
  otp: string;
  expiresInMinutes: number;
  config?: SmtpConfig;
  transport?: Pick<Transporter, 'sendMail'>;
}): Promise<{ delivered: 'smtp' | 'console' | 'skipped' }> {
  const cfg: SmtpConfig = params.config ?? {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
  };

  if (!cfg.host.trim()) {
    if (env.NODE_ENV !== 'production') {
      console.log(`[DEV OTP] ${params.to}: ${params.otp}`);
      return { delivered: 'console' };
    }
    return { delivered: 'skipped' };
  }

  return sendInstitutionalEmail({
    to: params.to,
    email: buildOtpResetEmail({ otp: params.otp, expiresInMinutes: params.expiresInMinutes }),
    config: cfg,
    transport: params.transport,
  });
}

export async function notifyUsersByEmail(
  employeeIds: string[],
  email: RenderedEmail
): Promise<void> {
  if (!env.SMTP_HOST.trim()) return;
  const uniqueIds = [...new Set(employeeIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;
  try {
    const users = await prisma.user.findMany({
      where: { employeeId: { in: uniqueIds }, deletedAt: null, accountStatus: 'Active' },
      select: { email: true },
    });
    await Promise.all(users.map((u) => sendInstitutionalEmail({ to: u.email, email })));
  } catch (err) {
    console.warn('[MAILER] notification lookup failed:', err instanceof Error ? err.message : err);
  }
}
