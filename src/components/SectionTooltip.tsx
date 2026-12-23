import { Star } from 'lucide-react';
import { PRICE_BAND_MAP, formatGBP } from '../data/stadiumData';
import type { HoveredSectionInfo, RenderMode } from '../types/stadium';

interface SectionTooltipProps {
  info: HoveredSectionInfo | null;
  mode: RenderMode;
}

export function SectionTooltip({ info, mode }: SectionTooltipProps) {
  if (!info) return null;

  const { section, clientX, clientY } = info;
  const band = PRICE_BAND_MAP[section.priceBand];
  const color = mode === 'clay' ? band.clayColor : band.color;

  const width = 236;
  const height = 112;
  const left = Math.min(window.innerWidth - width - 16, Math.max(16, clientX + 18));
  const top = Math.min(window.innerHeight - height - 16, Math.max(72, clientY - 14));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed z-30 pointer-events-none rounded-xl border border-white/[0.12] bg-[#080a10]/96 px-4 py-3 shadow-2xl"
      style={{ left, top, width }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-serif text-lg font-medium text-[#f5f1ea] leading-none">
            Section {section.number}
          </p>
          <p className="text-[11px] text-stone-400 mt-1">{section.label}</p>
        </div>
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-[2px] mt-1 shrink-0"
          style={{ backgroundColor: color }}
        />
      </div>

      <div className="flex items-baseline justify-between mt-3 pt-2.5 border-t border-white/[0.08]">
        <span className="font-mono text-sm font-medium text-[#f5f1ea] tabular-nums">
          {formatGBP(section.price)}
        </span>
        <span className="text-[11px] text-stone-300 tabular-nums">
          {section.freeSeats} {section.freeSeats === 1 ? 'seat' : 'seats'} open
        </span>
      </div>

      <div className="flex items-center gap-1.5 mt-1.5">
        <span className="flex items-center gap-0.5" aria-label={`${section.rating} out of 5 sightline rating`}>
          {Array.from({ length: 5 }, (_, i) => (
            <Star
              key={i}
              className="w-3 h-3"
              fill={i < section.rating ? color : 'transparent'}
              stroke={i < section.rating ? color : 'rgba(255,255,255,0.2)'}
            />
          ))}
        </span>
        <span className="text-[10px] text-stone-400 truncate">{section.sightline}</span>
      </div>
    </div>
  );
}
