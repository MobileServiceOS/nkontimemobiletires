// src/lib/invoice.ts
// ═══════════════════════════════════════════════════════════════════
//  Customer-facing invoice PDF.
//
//  This document goes to the customer, so it shows revenue and nothing
//  else: no tire cost, no mileage, no margin. The internal note field is
//  suppressed unless it is explicitly marked customer-safe with a leading
//  "[c]" — the operator uses that field for reminders like "cheap, do not
//  repeat" and it must never reach the person paying.
//
//  jsPDF is imported DYNAMICALLY (~390 kB). Invoices are occasional and
//  this app opens on a phone over cellular, so the PDF engine is fetched
//  on the first invoice rather than sitting in the boot path of every
//  session that only logs a job.
// ═══════════════════════════════════════════════════════════════════

import type { jsPDF } from 'jspdf';
import { BUSINESS, loadLogoImage } from '@/config/business';
import { money } from '@/lib/format';
import { isStatusCancelled, isStatusPaid } from '@/lib/jobStatus';
import type { Job } from '@/types';

type RGB = [number, number, number];

const NAVY: RGB = [0, 20, 60];
const ORANGE: RGB = [240, 120, 0];
const OFFWHITE: RGB = [240, 240, 222];
const NEAR_BLK: RGB = [20, 20, 20];
const GRAY: RGB = [110, 110, 125];
const LGRAY: RGB = [215, 215, 222];
const WHITE: RGB = [255, 255, 255];
const PALE_BLUE: RGB = [175, 200, 225];

/** (954) 270-5974 from 9542705974; anything else passes through as typed. */
function formatPhone(raw: string): string {
  const digits = String(raw).replace(/\D/g, '');
  return digits.length === 10
    ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
    : raw;
}

export function invoiceNumber(job: Pick<Job, 'date' | 'id'>): string {
  return `${BUSINESS.invoicePrefix}-${(job.date || '').replace(/-/g, '')}-${(job.id || '').slice(-4).toUpperCase()}`;
}

/**
 * Render the invoice. Async because the PDF engine and the logo are both
 * fetched on demand; everything after that is synchronous drawing.
 */
export async function generateInvoicePDF(job: Job): Promise<jsPDF> {
  const { jsPDF: JsPDF } = await import('jspdf');
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 18;

  // ── Header bar ─────────────────────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 44, 'F');
  doc.setFillColor(...ORANGE);
  doc.rect(0, 44, W, 3, 'F');

  const logo = await loadLogoImage();
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', M, 8, 24, 24);
    } catch {
      /* unreadable image — fall through to text-only branding */
    }
  }

  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...WHITE);
  doc.text(BUSINESS.name, M + 30, 18);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255, 180, 90);
  doc.text(BUSINESS.tagline, M + 30, 25);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...PALE_BLUE);
  doc.text(`${BUSINESS.serviceLine}  ·  ${BUSINESS.phone}`, M + 30, 32);

  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ORANGE);
  doc.text('INVOICE', W - M, 20, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...PALE_BLUE);
  doc.text(`#${invoiceNumber(job)}`, W - M, 28, { align: 'right' });

  let y = 54;

  // ── Bill To ────────────────────────────────────────────────────────
  const custName = (job.customerName || '').trim() || 'Roadside Customer';
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...ORANGE);
  doc.text('BILL TO', M, y);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...NEAR_BLK);
  doc.text(custName, M, y + 8);
  if (job.customerPhone) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GRAY);
    doc.text(formatPhone(job.customerPhone), M, y + 16);
  }

  // ── Detail box ─────────────────────────────────────────────────────
  const dbX = 126;
  const dbW = 66;
  const statusText = isStatusPaid(job.status)
    ? 'PAID'
    : isStatusCancelled(job.status)
      ? 'CANCELLED'
      : (job.status || 'PENDING').toUpperCase();
  const details: [string, string][] = [
    ['Date', job.date || '—'],
    ['Location', job.area || '—'],
    ['Payment', job.payment || '—'],
    ['Status', statusText],
    ['Source', job.source || 'Direct'],
  ];
  const dbH = details.length * 7.4 + 5;
  doc.setFillColor(...OFFWHITE);
  doc.roundedRect(dbX, y - 5, dbW, dbH, 3, 3, 'F');
  let dy = y + 1;
  for (const [lbl, val] of details) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRAY);
    doc.text(lbl, dbX + 5, dy);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
    const color: RGB = lbl === 'Status' ? (val === 'PAID' ? [0, 110, 55] : [190, 30, 30]) : NAVY;
    doc.setTextColor(...color);
    doc.text(String(val), dbX + dbW - 4, dy, { align: 'right' });
    dy += 7.4;
  }
  y = Math.max(y + 30, y - 5 + dbH + 4);

  doc.setDrawColor(...LGRAY); doc.setLineWidth(0.25); doc.line(M, y, W - M, y);
  y += 8;

  // ── Line-item table ────────────────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.roundedRect(M, y - 4, W - M * 2, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...WHITE);
  doc.text('SERVICE DESCRIPTION', M + 4, y + 3);
  doc.text('QTY', 150, y + 3, { align: 'center' });
  doc.text('AMOUNT', W - M - 2, y + 3, { align: 'right' });
  y += 15;

  const svcLabel = `${job.service || 'Tire Service'} (Mobile Service)`;
  const metas = [
    job.area ? `Location: ${job.area}` : null,
    job.tireSize ? `Tire Size: ${job.tireSize}` : null,
    `Quantity: ${Number(job.qty || 1)}`,
  ].filter(Boolean) as string[];
  const rowH = 14 + metas.length * 6;

  doc.setFillColor(...OFFWHITE);
  doc.rect(M, y - 4, W - M * 2, rowH, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...NEAR_BLK);
  doc.text(svcLabel, M + 4, y + 3);
  let my = y + 9;
  for (const line of metas) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRAY);
    doc.text(line, M + 6, my);
    my += 6;
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...NAVY);
  doc.text(String(Number(job.qty || 1)), 150, y + 3, { align: 'center' });
  doc.text(money(job.revenue || 0), W - M - 2, y + 3, { align: 'right' });
  y += rowH + 4;

  // ── Note, only when explicitly marked customer-safe ────────────────
  const rawNote = String(job.note || '').trim();
  if (/^\[c\]/i.test(rawNote)) {
    const cleanNote = rawNote.replace(/^\[c\]\s*/i, '');
    doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(...GRAY);
    const nl = doc.splitTextToSize(`Note: ${cleanNote}`, W - M * 2 - 10) as string[];
    doc.text(nl, M + 4, y);
    y += nl.length * 5 + 6;
  }

  // ── Summary ────────────────────────────────────────────────────────
  doc.setDrawColor(...LGRAY); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
  y += 8;
  const rev = Number(job.revenue || 0);
  const summaryRows: [string, string][] = [
    [job.service || 'Tire Service', money(rev)],
    ['On-Site Mobile Service Included', '—'],
  ];
  for (const [lbl, val] of summaryRows) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRAY);
    doc.text(lbl, M + 4, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...NAVY);
    doc.text(val, W - M - 2, y, { align: 'right' });
    y += 7;
  }
  y += 4;

  // ── Total ──────────────────────────────────────────────────────────
  doc.setDrawColor(...LGRAY); doc.setLineWidth(0.25); doc.line(M, y, W - M, y);
  y += 6;
  const tx = W - M - 76;
  doc.setFillColor(...NAVY);
  doc.roundedRect(tx, y - 3, 76, 22, 3, 3, 'F');
  doc.setFillColor(...ORANGE);
  doc.roundedRect(tx, y - 3, 4, 22, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...PALE_BLUE);
  doc.text('TOTAL DUE', tx + 10, y + 5);
  doc.setFontSize(17); doc.setTextColor(...WHITE);
  doc.text(money(rev), W - M - 4, y + 12, { align: 'right' });
  y += 28;

  doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(...GRAY);
  doc.text('On-site mobile service completed. We come to you — no tow required.', M, y, { align: 'left' });

  // ── Footer ─────────────────────────────────────────────────────────
  const fy = 263;
  doc.setFillColor(...NAVY); doc.rect(0, fy, W, 34, 'F');
  doc.setFillColor(...ORANGE); doc.rect(0, fy, W, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...WHITE);
  doc.text(`Thank you for choosing ${BUSINESS.name} ${BUSINESS.tagline}`, W / 2, fy + 9, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...PALE_BLUE);
  doc.text(`${BUSINESS.phone}  ·  ${BUSINESS.email}`, W / 2, fy + 15, { align: 'center' });
  doc.text(`${BUSINESS.address}  ·  ${BUSINESS.website}`, W / 2, fy + 20, { align: 'center' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...ORANGE);
  doc.text(BUSINESS.hoursLine, W / 2, fy + 27, { align: 'center' });

  return doc;
}

/** Build and download the invoice for a job. */
export async function sendInvoice(job: Job): Promise<void> {
  const doc = await generateInvoicePDF(job);
  const name = (job.customerName || 'Job').replace(/\s+/g, '-');
  doc.save(`NKOnTime-Invoice-${(job.date || '').replace(/-/g, '')}-${name}.pdf`);
}
