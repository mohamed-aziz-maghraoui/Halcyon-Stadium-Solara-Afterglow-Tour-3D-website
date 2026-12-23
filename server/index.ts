import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  buildStadiumSections,
  PRICE_BAND_MAP,
  calculateBookingTotals,
} from '../src/data/stadiumData';
import type { BookingRecord } from '../src/types/stadium';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();
const port = Number(process.env.PORT || 3000);
const sections = buildStadiumSections();

type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'expired';
interface PaymentOrder {
  id: string;
  paymentRef: string;
  status: OrderStatus;
  expiresAt: number;
  holderName: string;
  holderEmail: string;
  sectionNumber: string;
  seatIds: string[];
  booking: BookingRecord;
  expectedAmount: number;
}

const orders = new Map<string, PaymentOrder>();
const bookedSeatIds = new Set<string>();

const apiBase = () =>
  process.env.KONNECT_ENV === 'production'
    ? 'https://api.konnect.network/api/v2'
    : 'https://api.sandbox.konnect.network/api/v2';

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts.shift() || 'Guest',
    lastName: parts.join(' ') || 'Customer',
  };
}

function releaseExpiredOrders() {
  const now = Date.now();
  for (const order of orders.values()) {
    if (order.status === 'pending' && order.expiresAt <= now) {
      order.status = 'expired';
    }
  }
}

app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, provider: 'konnect', environment: process.env.KONNECT_ENV === 'production' ? 'production' : 'sandbox' });
});

app.post('/api/payments/initiate', async (req, res) => {
  const apiKey = process.env.KONNECT_API_KEY;
  const walletId = process.env.KONNECT_WALLET_ID;
  if (!apiKey || !walletId) {
    return res.status(503).json({ error: 'Payment gateway is not configured. Add Konnect credentials on the server.' });
  }

  const { holderName, holderEmail, sectionNumber, seatIds } = req.body ?? {};
  if (
    typeof holderName !== 'string' || holderName.trim().length < 2 ||
    typeof holderEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(holderEmail) ||
    typeof sectionNumber !== 'string' ||
    !Array.isArray(seatIds) || seatIds.length < 1 || seatIds.length > 4 ||
    seatIds.some((id: unknown) => typeof id !== 'string') ||
    new Set(seatIds).size !== seatIds.length
  ) {
    return res.status(400).json({ error: 'Invalid ticket or customer details.' });
  }

  releaseExpiredOrders();
  const section = sections.find((item) => item.number === sectionNumber);
  if (!section) return res.status(400).json({ error: 'Invalid stadium section.' });

  const selectedSeats = seatIds.map((id: string) => section.seats.find((seat) => seat.id === id));
  if (selectedSeats.some((seat) => !seat || !seat.isFree)) {
    return res.status(400).json({ error: 'One or more selected seats are not valid for this section.' });
  }

  const unavailable = new Set<string>(bookedSeatIds);
  for (const order of orders.values()) {
    if (order.status === 'pending' && order.expiresAt > Date.now()) {
      order.seatIds.forEach((id) => unavailable.add(id));
    }
  }
  if (seatIds.some((id: string) => unavailable.has(id))) {
    return res.status(409).json({ error: 'One or more seats are being checked out or have already been sold. Please select different seats.' });
  }

  const band = PRICE_BAND_MAP[section.priceBand];
  const totals = calculateBookingTotals(section.price, seatIds.length);
  const orderId = randomUUID();
  const baseUrl = (process.env.APP_BASE_URL || `http://localhost:${port}`).replace(/\/$/, '');
  const { firstName, lastName } = splitName(holderName);
  const expectedAmount = Math.round(totals.total * 1000);

  try {
    const response = await fetch(`${apiBase()}/payments/init-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({
        receiverWalletId: walletId,
        token: 'TND',
        amount: expectedAmount,
        type: 'immediate',
        description: `Solara Afterglow Tour - Section ${sectionNumber}`,
        acceptedPaymentMethods: ['wallet', 'bank_card', 'e-DINAR'],
        lifespan: 15,
        checkoutForm: true,
        addPaymentFeesToAmount: false,
        firstName,
        lastName,
        email: holderEmail.trim(),
        orderId,
        successUrl: `${baseUrl}/?payment=success&order_id=${orderId}`,
        failUrl: `${baseUrl}/?payment=cancelled&order_id=${orderId}`,
        theme: 'dark',
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || typeof payload.payUrl !== 'string' || typeof payload.paymentRef !== 'string') {
      console.error('Konnect init-payment failed:', response.status, payload);
      return res.status(502).json({ error: 'Could not start the payment session. Please try again.' });
    }

    const booking: BookingRecord = {
      reference: `HLC-${orderId.slice(0, 6).toUpperCase()}`,
      holderName: holderName.trim(),
      holderEmail: holderEmail.trim(),
      sectionNumber: section.number,
      sectionLabel: section.label,
      priceBandLabel: band.label,
      pricePerSeat: section.price,
      seats: selectedSeats.map((seat) => ({
        id: seat!.id,
        row: seat!.row,
        seatNumber: seat!.seatNumber,
      })),
      subtotal: totals.subtotal,
      bookingFee: totals.bookingFee,
      total: totals.total,
      vipUpgraded: true,
      purchasedAt: new Date().toISOString(),
    };

    orders.set(orderId, {
      id: orderId,
      paymentRef: payload.paymentRef,
      status: 'pending',
      expiresAt: Date.now() + 15 * 60 * 1000,
      holderName: holderName.trim(),
      holderEmail: holderEmail.trim(),
      sectionNumber,
      seatIds,
      booking,
      expectedAmount,
    });

    return res.json({ payUrl: payload.payUrl, orderId });
  } catch (error) {
    console.error('Konnect request error:', error);
    return res.status(502).json({ error: 'Payment provider is temporarily unavailable.' });
  }
});

app.get('/api/payments/verify/:orderId', async (req, res) => {
  const apiKey = process.env.KONNECT_API_KEY;
  const order = orders.get(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'This payment session was not found. Please contact the venue if you were charged.' });
  if (order.status === 'paid') return res.json({ status: 'paid', booking: order.booking });
  if (order.status !== 'pending' || order.expiresAt <= Date.now()) {
    order.status = 'expired';
    return res.status(410).json({ error: 'This payment session has expired. Please start a new booking.' });
  }
  if (!apiKey) return res.status(503).json({ error: 'Payment gateway is not configured.' });

  try {
    const response = await fetch(`${apiBase()}/payments/${encodeURIComponent(order.paymentRef)}`, {
      headers: { 'x-api-key': apiKey },
    });
    const payload = await response.json().catch(() => ({}));
    const payment = payload.payment;
    if (!response.ok || !payment) {
      return res.status(502).json({ error: 'Could not verify the payment yet. Please refresh in a moment.' });
    }
    if (payment.status !== 'completed') {
      return res.status(202).json({ status: 'pending', message: 'Payment has not been confirmed yet.' });
    }
    const paidAmount = Number(payment.amount);
    const reachedAmount = Number(payment.reachedAmount);
    if (
      payment.token !== 'TND' ||
      !Number.isFinite(paidAmount) ||
      paidAmount !== order.expectedAmount ||
      !Number.isFinite(reachedAmount) ||
      reachedAmount < order.expectedAmount
    ) {
      return res.status(409).json({ error: 'The payment amount or currency does not match this booking.' });
    }

    order.status = 'paid';
    order.seatIds.forEach((id) => bookedSeatIds.add(id));
    return res.json({ status: 'paid', booking: order.booking });
  } catch (error) {
    console.error('Konnect verification error:', error);
    return res.status(502).json({ error: 'Payment verification is temporarily unavailable.' });
  }
});

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      configFile: path.resolve(root, 'vite.config.ts'),
      root,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(root, 'dist')));
    app.get('*', (_req, res) => res.sendFile(path.resolve(root, 'dist/index.html')));
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Halcyon Stadium server listening on http://localhost:${port}`);
    console.log(`Konnect environment: ${process.env.KONNECT_ENV === 'production' ? 'production' : 'sandbox'}`);
  });
}

start().catch((error) => {
  console.error('Server failed to start:', error);
  process.exit(1);
});
