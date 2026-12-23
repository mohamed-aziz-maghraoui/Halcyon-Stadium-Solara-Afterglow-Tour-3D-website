import { Camera, RotateCcw } from 'lucide-react';
import { SHOW_TITLE, VENUE_NAME } from '../data/stadiumData';
import type { RenderMode, ViewStep } from '../types/stadium';

interface TopBarProps {
  step: ViewStep;
  mode: RenderMode;
  hasSelectedSection: boolean;
  onModeChange: (mode: RenderMode) => void;
  onStepNavigate: (target: 'overview' | 'section' | 'checkout') => void;
  onResetView: () => void;
  onSaveShot: () => void;
}

export function TopBar({
  step,
  mode,
  hasSelectedSection,
  onModeChange,
  onStepNavigate,
  onResetView,
  onSaveShot,
}: TopBarProps) {
  const stepIndex =
    step === 'overview' ? 0 : step === 'section' || step === 'seat' ? 1 : 2;

  return (
    <header
      className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-6 py-4 sm:px-8 border-b border-white/[0.06]"
      style={{
        background:
          'linear-gradient(180deg, rgba(6,8,13,0.96) 0%, rgba(6,8,13,0.82) 70%, rgba(6,8,13,0) 100%)',
      }}
    >
      {/* Zone 1: Brand / Show */}
      <button
        type="button"
        onClick={onResetView}
        className="flex flex-col items-start text-left group whitespace-nowrap shrink-0"
        aria-label="Return to Halcyon Stadium overview"
      >
        <span className="font-serif text-xl sm:text-[26px] font-medium tracking-[0.02em] text-[#f5f1ea] leading-none group-hover:text-[#f2d699] transition-colors">
          {VENUE_NAME}
        </span>
        <span className="text-[10px] tracking-[0.2em] uppercase text-stone-400/90 mt-1.5">
          {SHOW_TITLE}
        </span>
      </button>

      {/* Zone 2: Minimal step trail */}
      <nav
        aria-label="Booking progress"
        className="hidden md:flex items-center gap-6 text-[12px] tracking-[0.04em] text-stone-400 whitespace-nowrap shrink-0"
      >
        <button
          type="button"
          onClick={() => onStepNavigate('overview')}
          className={`transition-colors whitespace-nowrap shrink-0 ${
            stepIndex === 0
              ? 'text-[#f5f1ea] font-medium underline underline-offset-8 decoration-[#e8c67e]'
              : 'hover:text-stone-200'
          }`}
        >
          01 Pick a section
        </button>
        <span aria-hidden="true" className="text-white/15">
          ·
        </span>
        <button
          type="button"
          disabled={!hasSelectedSection}
          onClick={() => onStepNavigate('section')}
          className={`transition-colors whitespace-nowrap shrink-0 ${
            stepIndex === 1
              ? 'text-[#f5f1ea] font-medium underline underline-offset-8 decoration-[#e8c67e]'
              : hasSelectedSection
                ? 'hover:text-stone-200'
                : 'text-stone-600 cursor-not-allowed'
          }`}
        >
          02 Pick your seats
        </button>
        <span aria-hidden="true" className="text-white/15">
          ·
        </span>
        <button
          type="button"
          onClick={() => onStepNavigate('checkout')}
          className={`transition-colors whitespace-nowrap shrink-0 ${
            stepIndex === 2
              ? 'text-[#f2d699] font-medium underline underline-offset-8 decoration-[#e8c67e]'
              : 'hover:text-stone-200'
          }`}
        >
          03 VIP Skybox
        </button>
      </nav>

      {/* Zone 3: Mode toggle & concise actions */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          role="group"
          aria-label="Visual render mode"
          className="flex items-center p-0.5 rounded-lg border border-white/[0.1] bg-[#0a0c14]/92"
        >
          <button
            type="button"
            onClick={() => onModeChange('live')}
            aria-pressed={mode === 'live'}
            className={`px-3 py-1.5 text-[11px] font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'live'
                ? 'bg-[#f5f1ea] text-stone-950'
                : 'text-stone-400 hover:text-stone-100'
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => onModeChange('clay')}
            aria-pressed={mode === 'clay'}
            className={`px-3 py-1.5 text-[11px] font-medium tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'clay'
                ? 'bg-[#f5f1ea] text-stone-950'
                : 'text-stone-400 hover:text-stone-100'
            }`}
          >
            Clay
          </button>
        </div>

        <button
          type="button"
          onClick={onSaveShot}
          aria-label="Save 2560x1440 PNG screenshot (shortcut P)"
          title="Save current view as PNG (P)"
          className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/[0.1] bg-[#0a0c14]/92 text-stone-300 hover:text-[#f5f1ea] hover:border-white/25 transition-colors shrink-0"
        >
          <Camera className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onResetView}
          aria-label="Reset camera to stadium overview"
          title="Reset view"
          className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/[0.1] bg-[#0a0c14]/92 text-stone-300 hover:text-[#f5f1ea] hover:border-white/25 transition-colors shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
