/**
 * Compact SMS Referral Summary builder (HC-05 stretch requirement).
 * Produces single-segment GSM-safe (<= 160 chars) referral messages that
 * queue offline in SQLite and can be opened in the device SMS app when 2G returns.
 */

export const MAX_REFERRAL_SMS_CHARS = 160;

export interface CompactReferralSmsInput {
  sectionIds?: string[];
  ashaId?: string;
  village?: string;
  memberId?: string;
  summaryHint?: string;
  facility?: string;
}

function cleanField(value: string | undefined, maxLen: number): string {
  if (!value) return '';
  return value
    .replace(/[\r\n|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function buildCompactReferralSms(input: CompactReferralSmsInput): string {
  const facility = cleanField(input.facility, 28) || 'Chandrapuri DH / 108';
  const sec = (input.sectionIds || [])
    .map((s) => cleanField(s, 14))
    .filter(Boolean)
    .slice(0, 2)
    .join(',');
  const asha = cleanField(input.ashaId, 14);
  const village = cleanField(input.village, 18);
  const member = cleanField(input.memberId, 14);
  const hint = cleanField(input.summaryHint, 64);

  const parts: string[] = [`URGENT REFERRAL -> ${facility}`];
  if (sec) parts.push(`Sec:${sec}`);
  if (asha) parts.push(`ASHA:${asha}`);
  if (village) parts.push(`Vlg:${village}`);
  if (member) parts.push(`ID:${member}`);
  if (hint) parts.push(hint);

  let msg = parts.join(' | ');
  if (msg.length <= MAX_REFERRAL_SMS_CHARS) {
    return msg;
  }

  // Progressively trim optional hint first to preserve facility + section + worker metadata within 160 chars.
  const withoutHintParts = parts.filter((p) => p !== hint);
  const base = withoutHintParts.join(' | ');
  if (!hint) {
    return base.slice(0, MAX_REFERRAL_SMS_CHARS).trim();
  }
  const remaining = MAX_REFERRAL_SMS_CHARS - base.length - 3;
  if (remaining >= 10) {
    return `${base} | ${hint.slice(0, remaining).trim()}`;
  }
  return base.slice(0, MAX_REFERRAL_SMS_CHARS).trim();
}

export function buildSmsLaunchUri(body: string, recipient = ''): string {
  const cleanRecipient = recipient.replace(/[^\d+]/g, '');
  const encodedBody = encodeURIComponent(body.slice(0, MAX_REFERRAL_SMS_CHARS));
  return cleanRecipient ? `sms:${cleanRecipient}?body=${encodedBody}` : `sms:?body=${encodedBody}`;
}
