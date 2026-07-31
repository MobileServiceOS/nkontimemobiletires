// src/lib/authErrors.ts
// ═══════════════════════════════════════════════════════════════════
//  Firebase auth errors → something the operator can act on.
//
//  Raw Firebase messages are written for developers and leak console
//  instructions into the app, e.g.
//
//    "Firebase: The given sign-in provider is disabled for this Firebase
//     project. Enable it in the Firebase console, under the sign-in
//     method tab of the Auth section. (auth/operation-not-allowed)."
//
//  Someone standing at a van at 7am cannot use that. Each message below
//  says what happened and what to do instead.
//
//  Anything unrecognized falls through to the original text rather than a
//  generic "sign-in failed" — an unfamiliar error is still more useful
//  verbatim than flattened into nothing.
// ═══════════════════════════════════════════════════════════════════

const MESSAGES: Record<string, string> = {
  // The project has that provider switched off. For N&K this is the
  // Google button: email + password is the enabled method.
  'auth/operation-not-allowed':
    'That sign-in method isn’t enabled for this app. Use your email and password below.',

  // Firebase collapsed wrong-password and unknown-user into one code to
  // avoid leaking which accounts exist. The copy follows suit.
  'auth/invalid-login-credentials': 'Email or password is incorrect.',
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/user-disabled': 'This account has been disabled. Contact the admin.',

  'auth/too-many-requests':
    'Too many attempts. Wait a minute, then try again.',
  'auth/network-request-failed':
    'No connection. Check your signal and try again — the app still works offline.',

  'auth/popup-blocked':
    'Your browser blocked the sign-in window. Allow pop-ups for this site, or sign in with email and password.',
  'auth/cancelled-popup-request': '',
  // Not an error — the operator shut the window themselves.
  'auth/popup-closed-by-user': '',

  'auth/unauthorized-domain':
    'This address isn’t authorized for sign-in. Add it under Firebase → Authentication → Settings → Authorized domains.',
};

/** Firebase puts the code on `.code`; older throws only carry it in the
 *  message text, so fall back to scraping the parenthesised form. */
function codeOf(e: unknown): string {
  const withCode = e as { code?: unknown };
  if (typeof withCode?.code === 'string') return withCode.code;
  const msg = e instanceof Error ? e.message : String(e ?? '');
  return msg.match(/\((auth\/[a-z-]+)\)/)?.[1] ?? '';
}

/**
 * A message worth showing. Returns '' for the cases that are not
 * failures at all (the operator dismissed the popup), so the caller can
 * stay silent rather than reporting a non-event.
 */
export function authErrorMessage(e: unknown): string {
  const code = codeOf(e);
  if (code in MESSAGES) return MESSAGES[code];
  const msg = e instanceof Error ? e.message : String(e ?? '');
  return msg.replace(/^Firebase:\s*/, '') || 'Sign-in failed. Try again.';
}
