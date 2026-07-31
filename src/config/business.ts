// src/config/business.ts
// ═══════════════════════════════════════════════════════════════════
//  Business identity — the contact details that appear on invoices, in
//  the review-request SMS, and in the app header.
//
//  This is the single-tenant counterpart to Mobile Service OS's per-
//  business `brand` document: N&K is the only tenant, so the values are
//  compiled in rather than fetched. Editing them here changes them
//  everywhere, which is the whole point of the file existing.
// ═══════════════════════════════════════════════════════════════════

export const BUSINESS = {
  /** Full legal name, used on the invoice footer and the JSON export. */
  legalName: 'N & K On Time Mobile Tires LLC',
  /** Display name for the header and invoice masthead. */
  name: 'N & K On Time',
  tagline: 'Mobile Tires',
  locationLine: 'Mobile Tires · Lauderhill, FL',
  phone: '(954) 270-5974',
  email: 'nkontimemobiletires@gmail.com',
  address: '2261 NW 49th Ave, Lauderhill, FL 33313',
  website: 'nkontimemobiletires.com',
  hoursLine: 'Open 24/7 — Mobile Tire Repair & Roadside Assistance',
  serviceLine: '24/7 Mobile Tire Service  ·  Lauderhill, FL',
  /** Prefix for generated invoice numbers: NK-YYYYMMDD-XXXX. */
  invoicePrefix: 'NK',
  /** Fallback city for the review SMS when a job has no area recorded. */
  defaultRegion: 'South Florida',
} as const;

/** Logo URL. Resolved against the deploy base path so it works both on the
 *  GitHub Pages project subpath and on a root-domain build. */
export const LOGO_SRC = `${import.meta.env.BASE_URL}icon-512.png`;

let logoPromise: Promise<HTMLImageElement | null> | null = null;

/**
 * Load the logo as an <img> for jsPDF.
 *
 * jsPDF cannot take a bare URL — it needs image data or a decoded
 * HTMLImageElement. The result is cached for the session so printing ten
 * invoices decodes the PNG once. Resolves to null if the image fails to
 * load, and the invoice renders text-only branding instead of failing.
 */
export function loadLogoImage(): Promise<HTMLImageElement | null> {
  if (logoPromise) return logoPromise;
  logoPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });
  return logoPromise;
}
