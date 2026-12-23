import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { PRICE_BAND_MAP, formatGBP } from '../data/stadiumData';
import type {
  BookingRecord,
  RenderMode,
  StadiumSeat,
  StadiumSection,
  ViewStep,
} from '../types/stadium';

interface BottomDockProps {
  step: ViewStep;
  mode: RenderMode;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  sections: StadiumSection[];
  selectedSection: StadiumSection | null;
  selectedSeats: StadiumSeat[];
  focusedSeat: StadiumSeat | null;
  booking: BookingRecord | null;
  isExportingAll: boolean;
  exportStatus: string | null;
  onQuickJumpOverview: () => void;
  onQuickJumpSection: (sectionNumber: string) => void;
  onQuickJumpLower: () => void;
  onQuickJumpUpper: () => void;
  onQuickJumpVip: () => void;
  onPrevSection: () => void;
  onNextSection: () => void;
  onToggleSeat: (seat: StadiumSeat) => void;
  onClearSelection: () => void;
  onPickPair: () => void;
  onViewFromSeat: (seat: StadiumSeat) => void;
  onPrevSeat: () => void;
  onNextSeat: () => void;
  onBackToSection: () => void;
  onOpenCheckout: () => void;
  onShowPass: () => void;
  onExportAllClay: () => void;
  onNewBooking: () => void;
}

export function BottomDock({
  step,
  mode,
  collapsed,
  onToggleCollapsed,
  sections,
  selectedSection,
  selectedSeats,
  focusedSeat,
  booking,
  isExportingAll,
  exportStatus,
  onQuickJumpOverview,
  onQuickJumpSection,
  onQuickJumpLower,
  onQuickJumpUpper,
  onQuickJumpVip,
  onPrevSection,
  onNextSection,
  onToggleSeat,
  onClearSelection,
  onPickPair,
  onViewFromSeat,
  onPrevSeat,
  onNextSeat,
  onBackToSection,
  onOpenCheckout,
  onShowPass,
  onExportAllClay,
  onNewBooking,
}: BottomDockProps) {
  const section106 = sections.find((s) => s.number === '106') ?? sections[7];
  const selectedIds = new Set(selectedSeats.map((s) => s.id));
  const selectedBand = selectedSection
    ? PRICE_BAND_MAP[selectedSection.priceBand]
    : null;
  const seatRows = selectedSection
    ? Array.from({ length: selectedSection.rows }, (_, idx) => ({
        row: idx + 1,
        seats: selectedSection.seats.filter((s) => s.row === idx + 1),
      }))
    : [];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(860px,calc(100vw-24px))] pointer-events-none">
      {/* Subtle collapse toggle chip attached to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-white/[0.08] bg-[#080a10]/94 text-[11px] font-medium text-stone-400 hover:text-[#f5f1ea] transition-colors"
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Show controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Hide controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-2xl border border-white/[0.08] bg-[#080a10]/95 px-4 py-3.5 sm:px-6 shadow-2xl">
          {/* Status line for clay exports when active */}
          {exportStatus && (
            <div className="mb-2.5 pb-2 border-b border-white/10 text-xs text-[#e8c67e] font-mono tabular-nums">
              {exportStatus}
            </div>
          )}

          {/* OVERVIEW STEP */}
          {step === 'overview' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm text-stone-200 font-medium whitespace-nowrap">
                  {mode === 'clay'
                    ? 'Clay view aligned 1:1 with seats'
                    : 'Hover any section, click to step inside'}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5 whitespace-nowrap">
                  Drag to orbit · Scroll to zoom · P save PNG · O all 7 clay
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {section106 && (
                  <button
                    type="button"
                    onClick={() => onQuickJumpSection(section106.number)}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#f5f1ea] text-stone-950 hover:bg-[#f2d699] transition-colors whitespace-nowrap"
                  >
                    Enter Section {section106.number}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onQuickJumpLower}
                  className="px-2.5 py-1.5 text-xs text-stone-300 rounded-lg border border-white/10 hover:bg-white/8 hover:text-stone-100 transition-colors whitespace-nowrap"
                >
                  Lower bowl
                </button>
                <button
                  type="button"
                  onClick={onQuickJumpUpper}
                  className="px-2.5 py-1.5 text-xs text-stone-300 rounded-lg border border-white/10 hover:bg-white/8 hover:text-stone-100 transition-colors whitespace-nowrap"
                >
                  Upper bowl
                </button>
                <button
                  type="button"
                  onClick={onQuickJumpVip}
                  className="px-2.5 py-1.5 text-xs text-[#e8c67e] rounded-lg border border-[#e8c67e]/30 hover:bg-[#e8c67e]/10 transition-colors whitespace-nowrap"
                >
                  VIP skybox
                </button>
                {booking && (
                  <button
                    type="button"
                    onClick={onShowPass}
                    className="px-2.5 py-1.5 text-xs text-[#f2d699] rounded-lg border border-white/15 hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    My pass
                  </button>
                )}
                {mode === 'clay' && (
                  <button
                    type="button"
                    disabled={isExportingAll}
                    onClick={onExportAllClay}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-100 rounded-lg border border-white/20 hover:bg-white/10 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isExportingAll ? 'Exporting...' : 'Save all 7'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* SECTION / SEAT PICKER STEP */}
          {step === 'section' && selectedSection && selectedBand && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-[2px] self-center"
                    style={{
                      backgroundColor:
                        mode === 'clay' ? selectedBand.clayColor : selectedBand.color,
                    }}
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onPrevSection}
                      aria-label="Previous section"
                      title="Previous section (←)"
                      className="p-1 rounded-md text-stone-400 hover:text-[#f5f1ea] hover:bg-white/[0.08] transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <h2 className="font-serif text-xl font-medium text-[#f5f1ea] leading-none">
                      Section {selectedSection.number}
                    </h2>
                    <button
                      type="button"
                      onClick={onNextSection}
                      aria-label="Next section"
                      title="Next section (→)"
                      className="p-1 rounded-md text-stone-400 hover:text-[#f5f1ea] hover:bg-white/[0.08] transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="text-xs text-stone-400">
                    {selectedSection.label} · {formatGBP(selectedSection.price)} each ·{' '}
                    <span className="tabular-nums">
                      {selectedSection.freeSeats}/{selectedSection.totalSeats} open
                    </span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearSelection}
                      className="px-2 py-1.5 text-xs text-stone-400 hover:text-stone-100 transition-colors whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onPickPair}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-stone-200 rounded-lg border border-white/14 hover:bg-white/8 transition-colors whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Pick 2 together</span>
                  </button>
                  <button
                    type="button"
                    onClick={onQuickJumpOverview}
                    className="px-2.5 py-1.5 text-xs text-stone-400 hover:text-stone-100 transition-colors whitespace-nowrap"
                  >
                    Back to bowl
                  </button>
                </div>
              </div>

              {/* Full interactive seat grid synced 1:1 with the 3D empty arena seats */}
              <div
                aria-label={`Seats in Section ${selectedSection.number}`}
                className="overflow-auto thin-scroll py-1 max-h-[144px]"
              >
                <div className="flex flex-col gap-1 min-w-max mx-auto items-center">
                  <span className="text-[10px] tracking-[0.18em] uppercase text-stone-500 mb-0.5">
                    Stage this way · {selectedSection.freeSeats} of {selectedSection.totalSeats} seats open
                  </span>
                  {seatRows.map(({ row, seats }) => (
                    <div key={row} className="flex items-center gap-1">
                      <span className="w-8 text-right font-mono text-[10px] text-stone-500 pr-1 tabular-nums">
                        R{row}
                      </span>
                      {seats.map((seat) => {
                        const isPicked = selectedIds.has(seat.id);
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={!seat.isFree}
                            onClick={() => onToggleSeat(seat)}
                            title={
                              seat.isFree
                                ? `Row ${seat.row}, Seat ${seat.seatNumber} — ${formatGBP(selectedSection.price)}`
                                : `Row ${seat.row}, Seat ${seat.seatNumber} — Reserved`
                            }
                            aria-label={`Row ${seat.row} Seat ${seat.seatNumber}${
                              seat.isFree ? (isPicked ? ' selected' : ' available') : ' reserved'
                            }`}
                            aria-pressed={isPicked}
                            className={`w-5 h-5 rounded-[4px] text-[9px] font-mono transition-colors ${
                              isPicked
                                ? 'bg-[#f2d699] text-stone-950 font-semibold'
                                : seat.isFree
                                  ? 'hover:brightness-125 text-stone-950/75'
                                  : 'bg-white/[0.06] text-stone-600 cursor-not-allowed line-through'
                            }`}
                            style={
                              seat.isFree && !isPicked
                                ? {
                                    backgroundColor:
                                      mode === 'clay'
                                        ? selectedBand.clayColor
                                        : selectedBand.color,
                                  }
                                : undefined
                            }
                          >
                            {seat.seatNumber}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Action row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="text-xs text-stone-300 tabular-nums">
                  {selectedSeats.length > 0 ? (
                    <>
                      Selected:{' '}
                      <span className="text-stone-100 font-medium">
                        {selectedSeats
                          .map((s) => `R${s.row} S${s.seatNumber}`)
                          .join(', ')}
                      </span>{' '}
                      · {formatGBP(selectedSeats.length * selectedSection.price)}
                    </>
                  ) : (
                    'Click any coloured seat above or directly in the 3D bowl'
                  )}
                </span>

                <div className="flex items-center gap-2">
                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onViewFromSeat(selectedSeats[0])}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-100 rounded-lg border border-white/18 hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View from seat</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={selectedSeats.length === 0}
                    onClick={onOpenCheckout}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d99d] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>
                      Buy{' '}
                      {selectedSeats.length > 0
                        ? `${selectedSeats.length} ${selectedSeats.length === 1 ? 'ticket' : 'tickets'}`
                        : 'tickets'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* FIRST-PERSON SEAT VIEW STEP */}
          {step === 'seat' && selectedSection && focusedSeat && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-serif text-xl text-[#f5f1ea] leading-none">
                  View from Section {selectedSection.number} · Row {focusedSeat.row}, Seat{' '}
                  {focusedSeat.seatNumber}
                </p>
                <p className="text-xs text-stone-400 mt-1">
                  {selectedSection.sightline} · Drag to look · ← → step seats
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onPrevSeat}
                  aria-label="Previous seat view"
                  title="Previous seat (←)"
                  className="p-1.5 text-stone-300 rounded-lg border border-white/14 hover:bg-white/8 hover:text-[#f5f1ea] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onNextSeat}
                  aria-label="Next seat view"
                  title="Next seat (→)"
                  className="p-1.5 text-stone-300 rounded-lg border border-white/14 hover:bg-white/8 hover:text-[#f5f1ea] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onBackToSection}
                  className="px-3 py-1.5 text-xs text-stone-200 rounded-lg border border-white/14 hover:bg-white/8 transition-colors whitespace-nowrap"
                >
                  Adjust seats
                </button>
                <button
                  type="button"
                  onClick={onQuickJumpVip}
                  className="px-2.5 py-1.5 text-xs text-[#e8c67e] rounded-lg border border-[#e8c67e]/30 hover:bg-[#e8c67e]/10 transition-colors whitespace-nowrap"
                >
                  VIP skybox
                </button>
                <button
                  type="button"
                  disabled={selectedSeats.length === 0}
                  onClick={onOpenCheckout}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] transition-colors whitespace-nowrap"
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Buy tickets</span>
                </button>
              </div>
            </div>
          )}

          {/* VIP SKYBOX STEP */}
          {step === 'vip' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-serif text-xl text-[#f2d699] leading-none flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#e8c67e]" />
                  <span>Glass VIP Skybox · Under Upper Tier</span>
                </p>
                <p className="text-xs text-stone-400 mt-1">
                  {booking
                    ? `Confirmed for ${booking.holderName} · Ref ${booking.reference} · Drag to look across the stadium`
                    : 'Private glass-walled suite facing the main stage · Drag to look around'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {booking && (
                  <button
                    type="button"
                    onClick={onShowPass}
                    className="px-3 py-1.5 text-xs font-medium text-[#f2d699] rounded-lg border border-[#e8c67e]/35 hover:bg-[#e8c67e]/10 transition-colors whitespace-nowrap"
                  >
                    View VIP pass
                  </button>
                )}
                <button
                  type="button"
                  onClick={onQuickJumpOverview}
                  className="px-3 py-1.5 text-xs text-stone-200 rounded-lg border border-white/14 hover:bg-white/8 transition-colors whitespace-nowrap"
                >
                  Explore bowl
                </button>
                {booking && (
                  <button
                    type="button"
                    onClick={onNewBooking}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#f5f1ea] text-stone-950 hover:bg-[#f2d699] transition-colors whitespace-nowrap"
                  >
                    Book again
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
