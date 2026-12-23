import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  PRICE_BAND_MAP,
  SHOW_TITLE,
  VENUE_NAME,
  calculateBookingTotals,
  formatGBP,
} from '../data/stadiumData';
import type { StadiumSeat, StadiumSection } from '../types/stadium';

interface CheckoutDrawerProps {
  open: boolean;
  section: StadiumSection | null;
  seats: StadiumSeat[];
  onClose: () => void;
}

export function CheckoutDrawer({
  open,
  section,
  seats,
  onClose,
}: CheckoutDrawerProps) {
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [paymentError, setPaymentError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setErrors({});
      setPaymentError('');
    }
  }, [open]);

  if (!open || !section || seats.length === 0) return null;

  const band = PRICE_BAND_MAP[section.priceBand];
  const totals = calculateBookingTotals(section.price, seats.length);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!section || isSubmitting) return;

    const nextErrors: { name?: string; email?: string } = {};
    const trimmedName = holderName.trim();
    const trimmedEmail = holderEmail.trim();

    if (trimmedName.length < 2) {
      nextErrors.name = 'Please enter the ticket holder’s full name.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    setPaymentError('');
    try {
      const response = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          holderName: trimmedName,
          holderEmail: trimmedEmail,
          sectionNumber: section.number,
          seatIds: seats.map((seat) => seat.id),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.payUrl !== 'string') {
        throw new Error(payload.error || 'Unable to start checkout. Please try again.');
      }
      window.location.assign(payload.payUrl);
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Payment could not be started.');
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-heading"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#080a10] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close checkout"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        <p className="text-[10px] uppercase tracking-[0.18em] text-[#e8c67e]">
          {SHOW_TITLE}
        </p>
        <h2
          id="checkout-heading"
          className="font-serif text-3xl font-medium text-stone-100 mt-1"
        >
          Complete booking
        </h2>
        <p className="text-xs text-stone-400 mt-1">
          {VENUE_NAME} · Section {section.number} ({band.label})
        </p>

        <div className="mt-5 rounded-xl bg-white/[0.04] border border-white/8 px-4 py-3 text-xs">
          <div className="flex items-center justify-between text-stone-300">
            <span>Seats</span>
            <span className="font-mono text-stone-100 tabular-nums">
              {seats.map((s) => `Row ${s.row} Seat ${s.seatNumber}`).join(' · ')}
            </span>
          </div>
          <div className="flex items-center justify-between text-stone-400 mt-2">
            <span>
              {seats.length} × {formatGBP(section.price)}
            </span>
            <span className="font-mono tabular-nums">{formatGBP(totals.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-stone-400 mt-1">
            <span>Venue fee (8%)</span>
            <span className="font-mono tabular-nums">{formatGBP(totals.bookingFee)}</span>
          </div>
          <div className="flex items-center justify-between text-stone-100 font-medium mt-2.5 pt-2.5 border-t border-white/10">
            <span>Total due</span>
            <span className="font-mono text-sm tabular-nums">{formatGBP(totals.total)}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5" noValidate>
          <div>
            <label
              htmlFor="holder-name"
              className="block text-xs font-medium text-stone-300 mb-1.5"
            >
              Full name
            </label>
            <input
              id="holder-name"
              type="text"
              value={holderName}
              disabled={isSubmitting}
              onChange={(e) => {
                setHolderName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Alex Mercer"
              className="w-full rounded-lg border border-white/14 bg-[#080a10] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:border-amber-300 focus:outline-none disabled:opacity-50"
            />
            {errors.name && (
              <p className="text-[11px] text-rose-400 mt-1">{errors.name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="holder-email"
              className="block text-xs font-medium text-stone-300 mb-1.5"
            >
              Email address
            </label>
            <input
              id="holder-email"
              type="email"
              value={holderEmail}
              disabled={isSubmitting}
              onChange={(e) => {
                setHolderEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="alex@example.com"
              className="w-full rounded-lg border border-white/14 bg-[#080a10] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:border-amber-300 focus:outline-none disabled:opacity-50"
            />
            {errors.email && (
              <p className="text-[11px] text-rose-400 mt-1">{errors.email}</p>
            )}
          </div>

          <p className="text-[11px] text-stone-400 mt-1">
            Secure payment powered by Konnect. Tunisian bank cards, e-DINAR and supported wallets are available at checkout. Your ticket is confirmed only after payment verification.
          </p>
          {paymentError && (
            <p role="alert" className="text-[11px] text-rose-400">{paymentError}</p>
          )}

          <div className="flex items-center justify-end gap-2 mt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs text-stone-300 hover:text-stone-100 transition-colors disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors disabled:opacity-60"
            >
              {isSubmitting ? 'Connecting to Konnect…' : `Pay ${formatGBP(totals.total)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
