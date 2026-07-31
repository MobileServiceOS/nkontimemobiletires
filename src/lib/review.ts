// src/lib/review.ts
// ═══════════════════════════════════════════════════════════════════
//  Google review request over SMS.
//
//  The message names the service and the city on purpose. Reviews that
//  mention both feed the local search terms N&K actually competes for
//  ("mobile tire repair Lauderhill"), so the copy nudges the customer
//  toward including them rather than leaving a bare star rating.
// ═══════════════════════════════════════════════════════════════════

import { BUSINESS } from '@/config/business';
import { SVC_PHRASES } from '@/config/services';

export function buildReviewMsg(
  url: string,
  _customerName: string,
  service: string,
  city: string,
): string {
  const svc = SVC_PHRASES[service] || (service ? String(service).toLowerCase() : 'mobile tire service');
  const cityStr = (city || '').trim() || BUSINESS.defaultRegion;
  const link = (url || '').trim();
  let msg =
    `Thank you for choosing ${BUSINESS.name} ${BUSINESS.tagline} for your ${svc} in ${cityStr}. ` +
    'If you have a moment, please leave us a quick review and mention the service and city if possible. ' +
    'It really helps our local business.';
  if (link) msg += `\n\n${link}`;
  return msg;
}

/**
 * Open the SMS composer with the review request pre-filled.
 *
 * A missing phone number is not fatal — the composer opens with an empty
 * recipient so the operator can pick the contact. A missing review URL
 * IS fatal: sending "please review us" with no link wastes the ask.
 */
export function openReviewSMS(
  phone: string,
  url: string,
  customerName: string,
  service: string,
  city: string,
): void {
  if (!url) {
    alert('Set your Google Review URL in Settings first.');
    return;
  }
  const msg = encodeURIComponent(buildReviewMsg(url, customerName, service, city));
  const safePhone = phone ? String(phone).replace(/[^\d+]/g, '') : '';
  window.open(`${safePhone ? `sms:${safePhone}` : 'sms:'}?body=${msg}`);
}
