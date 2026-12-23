# Halcyon Stadium — Solara · Afterglow Tour

An interactive 3D concert stadium and ticket-booking experience built with React, Vite and Three.js.

## Konnect payments (Tunisia)

Ticket checkout is connected to [Konnect](https://konnect.network/), which supports Tunisian bank cards, e-DINAR and supported wallets. The checkout API runs on the Express server; the browser never receives the Konnect API key. Prices are displayed and charged in TND.

### Local setup

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env`.
3. Create a Konnect sandbox account and generate a sandbox API key and wallet ID in its dashboard.
4. Set `KONNECT_API_KEY` and `KONNECT_WALLET_ID` in `.env`. Keep these values private and never commit `.env`.
5. Keep `KONNECT_ENV=sandbox` and set `APP_BASE_URL=http://localhost:3000`.
6. Start the full-stack app with `npm run dev`.

The browser redirects customers to Konnect's hosted payment page. On return, the server retrieves the payment from Konnect and checks the completed status, currency and amount before it confirms the booking and reveals the ticket.

### Production deployment

Deploy this as a long-running Node.js service (not as a static-only site):

- Build: `npm run build`
- Start: `npm start`
- Set `NODE_ENV=production`, `PORT`, `APP_BASE_URL`, `KONNECT_ENV=production`, `KONNECT_API_KEY` and `KONNECT_WALLET_ID` in the hosting provider's secret/environment settings.
- Use the production credentials and wallet ID from your Konnect dashboard only after completing sandbox tests.

## Important production limitation

This repository currently keeps pending and confirmed orders in the Node process's memory. This is suitable for local integration testing and a single-process prototype, but it is **not production-ready ticket inventory**: a server restart clears those records, and multiple server instances do not share reservations. Before selling real tickets, persist orders and seat reservations in a database with atomic seat locking, and add a durable payment-notification/reconciliation workflow. Do not treat a browser redirect alone as proof of payment; the server-side Konnect verification is mandatory.

## Environment variables

See `.env.example`. Never put real payment credentials in source code, frontend variables (such as `VITE_*`), screenshots, or commits.
