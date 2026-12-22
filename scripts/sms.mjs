/**
 * sms.mjs — SMS delivery & pre-API staging handler for the local dev stack.
 *
 * Reads optional gateway configuration from environment (.env):
 *   SMS_API_URL     HTTPS endpoint for live SMS gateway (e.g. Hubtel / Arkesel)
 *   SMS_API_KEY     Bearer / API key for live SMS gateway
 *   SMS_SENDER_ID   Registered sender ID (default: EduTrack)
 *
 * When SMS_API_URL / SMS_API_KEY are not yet configured, valid phone numbers are
 * validated (E.164 / Ghana format) and handled cleanly in local sandbox staging
 * mode so SMS+Email dual workflows complete cleanly without breaking or jamming queues.
 */

let smsConfigCache = null;

function smsConfig() {
  if (smsConfigCache !== null) return smsConfigCache;
  const apiUrl = (process.env.SMS_API_URL ?? '').trim();
  const apiKey = (process.env.SMS_API_KEY ?? '').trim();
  const senderId = (process.env.SMS_SENDER_ID ?? 'EduTrack').trim() || 'EduTrack';
  smsConfigCache =
    apiUrl && apiKey
      ? { apiUrl, apiKey, senderId }
      : { apiUrl: '', apiKey: '', senderId };
  return smsConfigCache;
}

export function isSmsConfigured() {
  const cfg = smsConfig();
  return Boolean(cfg.apiUrl && cfg.apiKey);
}

/**
 * Validates Ghana local (024xxxxxxx / 05xxxxxxxx) or E.164 phone numbers (+233...).
 */
export function normalizePhoneNumber(raw) {
  const cleaned = String(raw ?? '').replace(/[\s()-]/g, '').trim();
  if (!cleaned) return null;
  if (/^0[235]\d{8}$/.test(cleaned)) {
    return `+233${cleaned.slice(1)}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * @param {{ to: string, message: string, senderName?: string }} sms
 */
export async function sendSms({ to, message, senderName }) {
  const normalized = normalizePhoneNumber(to);
  if (!normalized) {
    throw new Error(`Invalid SMS recipient phone number: ${String(to ?? '')}`);
  }
  const body = String(message ?? '').trim();
  if (!body) {
    throw new Error('SMS message body is empty');
  }

  const cfg = smsConfig();
  const senderId = String(senderName ?? cfg.senderId).slice(0, 11).trim() || 'EduTrack';

  if (!cfg.apiUrl || !cfg.apiKey) {
    const providerRef = `sms-sandbox-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    console.log(
      `[sms:sandbox] (SMS API not ready — staged cleanly)\n  to: ${normalized}\n  from: ${senderId}\n  msg: ${body.split('\n')[0].slice(0, 140)}`,
    );
    return {
      delivered: true,
      sandbox: true,
      to: normalized,
      providerRef,
      gatewayState: 'awaiting_sms_api',
    };
  }

  const res = await fetch(cfg.apiUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      to: normalized,
      from: senderId,
      message: body,
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`SMS gateway ${res.status}: ${errText.slice(0, 160)}`);
  }
  const data = await res.json().catch(() => ({}));
  return {
    delivered: true,
    sandbox: false,
    to: normalized,
    providerRef: String(data?.id ?? data?.messageId ?? `sms-${Date.now()}`),
    gatewayState: 'live_api',
  };
}
