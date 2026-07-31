# N & K On Time Mobile Tires — Business Tracker

Job logging, quoting, inventory, and payouts for N & K On Time Mobile Tires LLC.
A single-operator PWA: React + TypeScript + Vite, Firebase for auth and sync,
local-first so it keeps working with no signal at a roadside job.

Live: https://mobileserviceos.github.io/nkontimemobiletires/

This is a standalone app for one business — not a tenant of
[Mobile Service OS](https://github.com/MobileServiceOS/mobileserviceos). It
borrows structure and specific features from MSOS, but has no accounts,
billing, teams, or per-business branding.

## Running it

```bash
npm install
npm run dev        # http://localhost:5174/nkontimemobiletires/
npm run build      # typecheck + production build into dist/
npm run typecheck  # tsc --noEmit on its own
npm run preview    # serve the built dist/
```

Node 22. No env vars: the Firebase config is compiled in (`src/lib/firebase.ts`)
because a Firebase web `apiKey` is a public project identifier, not a secret —
access is enforced by Firestore Rules.

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds and
publishes `dist/` to GitHub Pages. The repo's **Settings → Pages → Source**
must be set to **GitHub Actions** (it previously served the repo root, where a
committed `index.html` used to live).

`vite.config.ts` sets `base` to `/nkontimemobiletires/` for the Pages project
URL. For a custom domain at the root, build with `VITE_BASE_PATH=/`.

## Layout

```
src/
├── main.tsx              entry: mount + mobile keyboard fix
├── App.tsx               state ownership, Firestore sync, tab routing
├── config/
│   ├── business.ts       name, phone, address, logo — invoice + header identity
│   ├── services.ts       service catalog, vehicle types, payment/source options
│   ├── cities.ts         service-area autocomplete
│   ├── defaults.ts       default pricing rules, DEFAULT_SETTINGS, EMPTY_JOB
│   └── seedInventory.ts  one-time initial stock count
├── lib/
│   ├── firebase.ts       init, collection refs, read/write helpers, hydration
│   ├── storage.ts        localStorage keys + safe load/persist
│   ├── format.ts         money, dates (America/New_York), ids, haptics
│   ├── pricing.ts        THE QUOTING ENGINE — costs, tiers, premiums, verdict
│   ├── week.ts           business-week bucketing and roll-ups
│   ├── jobStatus.ts      paid / uncollected / cancelled predicates
│   ├── sanitize.ts       coercion at every data boundary
│   ├── tireSize.ts       size normalization + rim grouping
│   ├── inventoryPlan.ts  stock draw-down planning and reversal
│   ├── inventoryBulk.ts  bulk paste parsing + dedupe merge
│   ├── exportData.ts     CSV/JSON builders for the data export
│   ├── download.ts       file delivery
│   ├── invoice.ts        customer-facing PDF (jsPDF, lazily imported)
│   ├── review.ts         Google review request SMS
│   └── migrate.ts        pull jobs from older localStorage namespaces
├── components/           shared UI (QuickQuote, CityInput, MoneyInput, …)
├── pages/                one file per tab
├── types/index.ts        domain model
└── styles/app.css        design tokens + all component styles
```

### Things worth knowing before changing them

**Firestore document shape is load-bearing.** `fbSet()` JSON-stringifies nested
objects before writing, and the `hydrate*` helpers parse them back. Live
documents were written that way by every previous build. Writing raw nested
maps produces documents the deployed app cannot read.

**Collection names are fixed:** `nk_jobs`, `nk_inventory`, `nk_expenses`, and
the single `nk_settings/main` document.

**Local-first ordering.** Every mutation lands in React state and localStorage
first; Firestore is an overlay. Sync failures are logged and swallowed on
purpose — losing the network degrades to offline, never to a crash mid-job.

**Pricing has two distinct tire rules.** Customer-supplied tires are priced as
flat-rate labor (no tire cost to recover); tires N&K supplies use a tier that
is profit *on top of* tire cost. Swapping them is the difference between a $220
job and a $90 one. See `src/lib/pricing.ts`.

**`SERVICE_KEYS` strings are identifiers, not copy.** Every saved per-service
pricing rule is keyed by the exact string. Renaming one orphans its rule.
