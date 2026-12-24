import { useEffect, useState } from 'react';
import { ArrowRight, RotateCw, Sparkles, X } from 'lucide-react';
import { VENUE_CONFIG } from '../config/venueConfig';
import { SHOW_TITLE, VENUE_NAME, formatGBP } from '../data/stadiumData';
import type { BookingRecord } from '../types/stadium';

interface VipTicketFlipProps {
  open: boolean;
  booking: BookingRecord | null;
  onClose: () => void;
  onFlyToSkybox: () => void;
}

export function VipTicketFlip({
  open,
  booking,
  onClose,
  onFlyToSkybox,
}: VipTicketFlipProps) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!open) {
      setFlipped(false);
      return;
    }
    const t = window.setTimeout(() => setFlipped(true), 650);
    return () => clearTimeout(t);
  }, [open]);

  if (!open || !booking) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-[#05060b]/90"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vip-ticket-title"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close ticket reveal"
        className="absolute top-6 right-6 p-2 rounded-lg border border-white/12 bg-[#0c0f18] text-stone-300 hover:text-stone-100 hover:bg-white/10 transition-colors"
      >
        <X className="w-5 h-5" />
      </button>

      <div className="text-center mb-6">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#e8c67e]">
          {flipped ? 'Complimentary Upgrade Unlocked' : 'Order Confirmed'}
        </p>
        <h2
          id="vip-ticket-title"
          className="font-serif text-3xl sm:text-4xl font-medium text-stone-100 mt-1"
        >
          {flipped ? 'Welcome to the Glass Skybox' : 'Preparing your ticket'}
        </h2>
      </div>

      {/* 3D Flip Ticket Card */}
      <div className="ticket-scene w-full max-w-[440px] h-[252px]">
        <div
          className={`ticket-card w-full h-full ${flipped ? 'is-flipped' : ''}`}
          onClick={() => setFlipped((f) => !f)}
        >
          {/* FRONT: Standard Ticket */}
          <div className="ticket-face absolute inset-0 rounded-2xl border border-white/15 bg-[#12151f] p-6 flex flex-col justify-between shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400">
                  {VENUE_NAME}
                </p>
                <p className="font-serif text-2xl text-stone-100 mt-0.5">{SHOW_TITLE}</p>
              </div>
              <span className="font-mono text-xs text-stone-400 tabular-nums">
                {booking.reference}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-3.5 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-stone-500">
                  Section
                </span>
                <p className="font-mono text-base text-stone-100 mt-0.5">
                  {booking.sectionNumber}
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-stone-500">
                  Seats
                </span>
                <p className="font-mono text-base text-stone-100 mt-0.5 tabular-nums">
                  {booking.seats.map((s) => `R${s.row}·S${s.seatNumber}`).join(', ')}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-stone-500">
                  Total
                </span>
                <p className="font-mono text-base text-stone-100 mt-0.5 tabular-nums">
                  {formatGBP(booking.total)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-stone-400">
              <span>{booking.holderName}</span>
              <span>Tap card to flip</span>
            </div>
          </div>

          {/* BACK: Upgraded Glass VIP Skybox Pass */}
          <div
            className="ticket-face ticket-face-back absolute inset-0 rounded-2xl border border-amber-300/60 p-6 flex flex-col justify-between shadow-2xl"
            style={{
              background:
                'linear-gradient(135deg, #1d160b 0%, #3a2a11 45%, #19130a 100%)',
            }}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>VIP Skybox Pass</span>
                </p>
                <p className="font-serif text-3xl text-amber-50 mt-0.5 leading-none">
                  {VENUE_NAME}
                </p>
              </div>
              <span className="font-mono text-xs text-amber-200/80 tabular-nums">
                {booking.reference}
              </span>
            </div>

            <div className="border-y border-amber-300/25 py-3.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-amber-200/70">
                  Private Suite
                </span>
                <p className="font-serif text-2xl text-amber-100 mt-0.5">
                  {VENUE_CONFIG.vipSuiteLabel}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-amber-200/70">
                  Guest
                </span>
                <p className="text-sm font-medium text-amber-50 mt-0.5">
                  {booking.holderName}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-amber-200/80">
              <span>{SHOW_TITLE} · Stage Panorama</span>
              <span className="font-mono">{VENUE_CONFIG.vipSuiteCode}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-7">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="flex items-center gap-1.5 px-4 py-2.5 text-xs text-stone-300 rounded-lg border border-white/15 hover:bg-white/8 hover:text-stone-100 transition-colors"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Flip ticket</span>
        </button>

        <button
          type="button"
          onClick={onFlyToSkybox}
          className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors"
        >
          <span>Fly into VIP skybox</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
