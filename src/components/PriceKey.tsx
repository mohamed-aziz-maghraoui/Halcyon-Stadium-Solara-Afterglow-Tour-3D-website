import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PRICE_BANDS, formatGBP } from '../data/stadiumData';
import type { PriceBandId, RenderMode } from '../types/stadium';

interface PriceKeyProps {
  mode: RenderMode;
  activeBand: PriceBandId | null;
  totalSeats: number;
  freeSeats: number;
  onToggleBand: (band: PriceBandId) => void;
  onResetReservations?: () => void;
}

export function PriceKey({
  mode,
  activeBand,
  totalSeats,
  freeSeats,
  onToggleBand,
  onResetReservations,
}: PriceKeyProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const reservedCount = Math.max(0, totalSeats - freeSeats);

  return (
    <>
      {/* Mobile compact toggle */}
      <div className="fixed left-4 top-[72px] z-20 sm:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-expanded={mobileOpen}
          className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#080a10]/94 px-3 py-1.5 text-[11px] font-medium text-stone-200 shadow-xl"
        >
          <span>Prices</span>
          {mobileOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-stone-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
          )}
        </button>

        {mobileOpen && (
          <aside
            aria-label="Price per ticket key"
            className="mt-2 rounded-xl border border-white/[0.08] bg-[#080a10]/96 px-4 py-3 w-52 shadow-2xl"
          >
            <div className="flex flex-col gap-0.5">
              {PRICE_BANDS.map((band) => {
                const isActive = activeBand === band.id;
                const swatch = mode === 'clay' ? band.clayColor : band.color;
                return (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => {
                      onToggleBand(band.id);
                      setMobileOpen(false);
                    }}
                    aria-pressed={isActive}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 -mx-2 rounded-md text-xs transition-colors ${
                      isActive
                        ? 'bg-white/[0.09] text-[#f5f1ea] font-medium'
                        : 'text-stone-300 hover:bg-white/[0.04] hover:text-[#f5f1ea]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: swatch }}
                      />
                      <span>{band.label}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-stone-400">
                      {formatGBP(band.price)}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] tracking-[0.06em] text-stone-500">
              <span>
                {reservedCount > 0
                  ? `${freeSeats.toLocaleString('en-GB')} open · ${reservedCount} booked`
                  : `All open · ${totalSeats.toLocaleString('en-GB')} seats`}
              </span>
              {reservedCount > 0 && onResetReservations && (
                <button
                  type="button"
                  onClick={onResetReservations}
                  className="text-[#e8c67e] hover:text-[#f2d699] underline underline-offset-2"
                >
                  Reset
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Desktop persistent legend */}
      <aside
        aria-label="Price per ticket key"
        className="fixed left-4 bottom-24 sm:left-6 sm:bottom-6 z-10 hidden sm:block rounded-xl border border-white/[0.08] bg-[#080a10]/92 px-4 py-3.5 w-56 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-white/[0.06]">
          <span className="text-[10px] font-medium tracking-[0.16em] uppercase text-stone-400">
            Price per ticket
          </span>
          {activeBand && (
            <button
              type="button"
              onClick={() => onToggleBand(activeBand)}
              className="text-[11px] text-[#f2d699] hover:text-amber-100 underline underline-offset-2"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-col gap-0.5">
          {PRICE_BANDS.map((band) => {
            const isActive = activeBand === band.id;
            const swatch = mode === 'clay' ? band.clayColor : band.color;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => onToggleBand(band.id)}
                aria-pressed={isActive}
                className={`flex items-center justify-between gap-2 px-2 py-1.5 -mx-2 rounded-md text-xs transition-colors ${
                  isActive
                    ? 'bg-white/[0.09] text-[#f5f1ea] font-medium'
                    : 'text-stone-300 hover:bg-white/[0.04] hover:text-[#f5f1ea]'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: swatch }}
                  />
                  <span>{band.label}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-stone-400">
                  {formatGBP(band.price)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] tracking-[0.06em] text-stone-500">
          <span className="tabular-nums">
            {reservedCount > 0
              ? `${freeSeats.toLocaleString('en-GB')} open · ${reservedCount} booked`
              : `All sections open · ${totalSeats.toLocaleString('en-GB')} seats`}
          </span>
          {reservedCount > 0 && onResetReservations && (
            <button
              type="button"
              onClick={onResetReservations}
              className="text-[#e8c67e] hover:text-[#f2d699] underline underline-offset-2 shrink-0"
            >
              Reset
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
