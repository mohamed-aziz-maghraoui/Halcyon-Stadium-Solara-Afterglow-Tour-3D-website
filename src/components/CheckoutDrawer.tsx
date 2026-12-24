import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { VENUE_CONFIG } from '../config/venueConfig';
import {
  PRICE_BAND_MAP,
  SHOW_TITLE,
  VENUE_NAME,
  calculateBookingTotals,
  formatGBP,
} from '../data/stadiumData';
import type { BookingRecord, StadiumSeat, StadiumSection } from '../types/stadium';

interface CheckoutDrawerProps {
  open: boolean;
  section: StadiumSection | null;
  seats: StadiumSeat[];
  onClose: () => void;
  onComplete: (record: BookingRecord) => void;
}

export function CheckoutDrawer({
  open,
  section,
  seats,
  onClose,
  onComplete,
}: CheckoutDrawerProps) {
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  useEffect(() => {
    if (open) {
      setErrors({});
    }
  }, [open]);

  if (!open || !section || seats.length === 0) return null;

  const band = PRICE_BAND_MAP[section.priceBand];
  const totals = calculateBookingTotals(section.price, seats.length);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!section) return;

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

    const refCode = `HLC-${Math.floor(100000 + Math.random() * 899999)}`;
    onComplete({
      reference: refCode,
      holderName: trimmedName,
      holderEmail: trimmedEmail,
      sectionNumber: section.number,
      sectionLabel: section.label,
      priceBandLabel: band.label,
      pricePerSeat: section.price,
      seats: seats.map((s) => ({
        id: s.id,
        row: s.row,
        seatNumber: s.seatNumber,
      })),
      subtotal: totals.subtotal,
      bookingFee: totals.bookingFee,
      total: totals.total,
      vipUpgraded: true,
      purchasedAt: new Date().toISOString(),
    });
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
          aria-label="Close checkout"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors"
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
            <span>{VENUE_CONFIG.bookingFeeLabel}</span>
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
              onChange={(e) => {
                setHolderName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Alex Mercer"
              className="w-full rounded-lg border border-white/14 bg-[#080a10] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:border-amber-300 focus:outline-none"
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
              onChange={(e) => {
                setHolderEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="alex@example.com"
              className="w-full rounded-lg border border-white/14 bg-[#080a10] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:border-amber-300 focus:outline-none"
            />
            {errors.email && (
              <p className="text-[11px] text-rose-400 mt-1">{errors.email}</p>
            )}
          </div>

          <p className="text-[11px] text-amber-200/85 mt-1">
            {VENUE_CONFIG.checkoutDemoNotice}
          </p>

          <div className="flex items-center justify-end gap-2 mt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs text-stone-300 hover:text-stone-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors"
            >
              Confirm purchase · {formatGBP(totals.total)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
