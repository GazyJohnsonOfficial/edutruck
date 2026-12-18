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

/**
 * @param {{to: string, subject: string, text: string, html?: string}} msg
 */
export async function sendMail({ to, subject, text, html }) {
  const cfg = smtpConfig();
  if (!cfg) {
    console.log(`[mail:dev] (SMTP not configured — email not sent)\n  to: ${to}\n  subject: ${subject}\n  ${text.split('\n')[0]}`);
    return { delivered: false };
  }
  if (!transporter) transporter = nodemailer.createTransport(cfg);
  const from =
    process.env.SMTP_FROM ??
    `"EduTrack" <${process.env.SMTP_USER}>`;
  await transporter.sendMail({ from, to, subject, text, html });
  return { delivered: true };
}
