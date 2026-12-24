# Halcyon Stadium — Buyer & Deployment Guide

Interactive 3D concert stadium seat picker built with **React 19**, **Vite 8**, **TypeScript**, **Tailwind CSS v4**, **Three.js**, **Express**, and **Firebase (Google Sign-In + Firestore)**.

## What's Included

- **Interactive 3D Stadium (3,300 empty seats by default)**: 2 tiers, 30 numbered sections, sculpted chairs, radial roof truss ribs, live stage screens, and volumetric lighting beams.
- **Seat-View Camera Transitions**: Click any section to dive in, select up to 4 seats, preview the stage sightline from any individual chair, and navigate with on-screen steppers or arrow keys.
- **Live & Clay Export Modes**: Toggle between Live and Clay modes (`?clay`), press `P` to save a 2560×1440 PNG of the current angle, or `O` to export all 7 clay reference angles.
- **VIP Skybox Pass Reveal**: Demo checkout flips into a gold glass-skybox pass and flies the camera inside the suite.
- **Google Sign-In & Cloud Bookings**: Signed-in users sync reservations in Firestore; signed-out guests still work seamlessly via `localStorage`.
- **Optional Studio Drawer**: Server-side document analysis (`.pdf`, `.docx`, `.xlsx`, `.pptx`) and live web search with source citations. Can be toggled off with a single flag.

---

## 1. Quick White-Label Rebranding (2 Minutes)

Edit a single file: **`src/config/venueConfig.ts`**

- `venueName` — Stadium or arena name
- `showTitle` — Concert, tour, or event title
- `vipSuiteLabel` / `vipSuiteCode` — Text printed on the gold VIP pass
- `currencySymbol` / `currencyLocale` — Switch between `£`, `$`, `€`, etc.
- `bookingFeeRate` / `bookingFeeLabel` — Adjust the venue fee percentage
- `maxSeatsPerBooking` — Maximum seats per order (1–4)
- `enableStudioDrawer` — Set to `false` to ship a pure 3D ticketing experience with no AI endpoints
- `priceBands` — Customize band names, prices, and highlight colors
- `quickSearches` — Customize starter chips inside the Studio Search tab

Also update `<title>` and meta description tags inside `index.html` to match your brand.

---

## 2. Replace With Your Own Firebase Project

Do **not** deploy with the demo seller configuration. Before going live:

1. Create a new Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Google** sign-in provider and add your production domain to **Authorized domains**.
3. Create a **Firestore** database and note its **database ID**.
4. Replace `firebase-applet-config.json` with your own web app configuration (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`).
5. Deploy the included `firestore.rules` file to your database:
   ```bash
   npx firebase-tools deploy --only firestore:rules
   ```
6. Review and load-test `firestore.rules` against your own access policies before launching to public traffic.

---

## 3. Environment Variables & Optional Studio Drawer

Copy `.env.example` to `.env` and fill in your own server-side credentials:

- `GEMINI_API_KEY` — Required only if `enableStudioDrawer` is `true`. Uses your own billing/quota plan. Never commit `.env` or expose keys to client code.
- `APP_URL` — Public HTTPS URL of your hosted deployment.
- `PORT` — HTTP port (default `3000`).

---

## 4. Connect Real Payments (Production)

Checkout is currently a **demo flow** (no card is charged). For live ticket sales:

1. Add a server-side payment endpoint (for example Stripe Checkout Sessions) in `server.ts`.
2. Recompute prices, fees, and seat availability on the server (never trust client totals).
3. Reserve seats atomically inside a payment webhook (`checkout.session.completed`) before marking a booking as confirmed.

---

## 5. Run & Build

```bash
npm install
npm run dev      # Starts full-stack Express + Vite dev server on http://localhost:3000
npm test         # Run seat & pricing unit tests (via npx tsx --test src/data/stadiumData.test.ts)
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Builds dist/ and bundles server.js
npm start        # Runs production server (node server.js)
```

## Pre-Sale Transfer Checklist

- [ ] Swap `firebase-applet-config.json` to the buyer's own Firebase project
- [ ] Configure the buyer's own `GEMINI_API_KEY` (or set `enableStudioDrawer: false`)
- [ ] Update `src/config/venueConfig.ts` and `index.html` metadata
- [ ] Connect real payments (Stripe or local gateway) before taking orders
- [ ] Review and test `firestore.rules` under the buyer's Firebase project
- [ ] Set `APP_URL` and authorize the buyer's custom domain in Firebase Auth
