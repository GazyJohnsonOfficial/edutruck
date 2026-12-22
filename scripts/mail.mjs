/**
 * mail.mjs — transactional email sender for the local dev stack.
 *
 * Reads SMTP config from environment (or repo-root .env via loadEnvFile):
 *   SMTP_HOST   default smtp.gmail.com
 *   SMTP_PORT   default 465 (implicit TLS)
 *   SMTP_USER   e.g. cryptichubuniversity@gmail.com
 *   SMTP_PASS   Gmail app password (16 chars, spaces optional)
 *   SMTP_FROM   optional display/from override
 *
 * If SMTP_USER/SMTP_PASS are unset the mail is logged to stdout instead of
 * sent — keeps dev usable without credentials. Never commit real secrets;
 * .env is gitignored.
 */
import nodemailer from 'nodemailer';

let transporter = null;
let configured = null;

function smtpConfig() {
  if (configured !== null) return configured;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, '');
  configured =
    user && pass
      ? {
          host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
          port: Number(process.env.SMTP_PORT ?? 465),
          secure: Number(process.env.SMTP_PORT ?? 465) === 465,
          auth: { user, pass },
        }
      : null;
  return configured;
}

export function isMailConfigured() {
  return smtpConfig() !== null;
}

function extractSenderAddress() {
  const raw = (process.env.SMTP_FROM ?? '').trim();
  const bracketed = raw.match(/<([^>]+)>/)?.[1]?.trim();
  if (bracketed && bracketed.includes('@')) return bracketed;
  if (raw && !raw.includes('<') && raw.includes('@')) return raw;
  return (process.env.SMTP_USER ?? '').trim();
}

function isDeliverableEmail(addr) {
  const s = String(addr ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return false;
  return !/\.(test|local|invalid|example)$/i.test(s);
}

/**
 * @param {{to: string, subject: string, text: string, html?: string, fromName?: string, replyTo?: string}} msg
 */
export async function sendMail({ to, subject, text, html, fromName, replyTo }) {
  const cfg = smtpConfig();
  if (!isDeliverableEmail(to)) {
    console.log(`[mail:dev] (non-routable recipient — logged cleanly)\n  to: ${to}\n  subject: ${subject}\n  ${text.split('\n')[0]}`);
    return { delivered: false, skippedTestDomain: true };
  }
  if (!cfg) {
    console.log(`[mail:dev] (SMTP not configured — email not sent)\n  to: ${to}\n  subject: ${subject}\n  ${text.split('\n')[0]}`);
    return { delivered: false };
  }
  if (!transporter) transporter = nodemailer.createTransport(cfg);
  const senderAddress = extractSenderAddress();
  const displayName = String(fromName ?? 'EduTrack School Portal').replace(/[\r\n"]/g, '').trim() || 'EduTrack School Portal';
  const from = senderAddress
    ? `"${displayName}" <${senderAddress}>`
    : (process.env.SMTP_FROM ?? `"${displayName}" <${process.env.SMTP_USER}>`);
  const mailOptions = { from, to, subject, text, html };
  if (isDeliverableEmail(replyTo)) {
    mailOptions.replyTo = String(replyTo).trim();
  }
  await transporter.sendMail(mailOptions);
  return { delivered: true };
}
