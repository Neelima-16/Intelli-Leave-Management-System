import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

let cachedTransport: Transporter | null = null;
let cachedKey = '';

function getTransport(cfg: SmtpConfig): Transporter {
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;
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

  try {
    const transporter = params.transport ?? getTransport(cfg);
    await transporter.sendMail({
      from: cfg.from,
      to: params.to,
      subject: 'Intelli Leave — Password Reset OTP',
      text: `Your password reset OTP is ${params.otp}. It expires in ${params.expiresInMinutes} minutes. If you did not request this, please ignore this email.`,
      html: `<p>Your password reset OTP is <strong style="font-size:18px;letter-spacing:2px;">${params.otp}</strong>.</p><p>It expires in ${params.expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.</p>`,
    });
    return { delivered: 'smtp' };
  } catch (err) {
    console.warn('[MAILER] failed to send OTP email:', err instanceof Error ? err.message : err);
    return { delivered: 'skipped' };
  }
}
