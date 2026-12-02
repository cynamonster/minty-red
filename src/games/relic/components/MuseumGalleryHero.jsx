import React, { useState, useEffect, useMemo } from 'react';
import { resolveRelicImageUrl } from '../datasets/artifacts';

/**
 * Matted Obsidian & Gold Museum Gallery Hero Frame.
 * Gently crossfades through 6–8 iconic artifacts strictly excluding today's Daily 5
 * so players see real museum photography without ever spoiling today's puzzle.
 */
export function MuseumGalleryHero({
  artifacts = [],
  excludeIds = [],
  className = '',
}) {
  const plates = useMemo(() => {
    if (!artifacts || artifacts.length === 0) return [];
    const excluded = new Set(excludeIds);
    const iconicCandidates = artifacts.filter(
      (a) => a.tier === 'iconic' && !excluded.has(a.id)
    );
    const pool = iconicCandidates.length >= 6
      ? iconicCandidates
      : artifacts.filter((a) => !excluded.has(a.id));

    // Pick 7 visually diverse iconic plates across distinct macro-regions
    const picked = [];
    const usedRegions = new Set();
    for (const item of pool) {
      if (picked.length >= 7) break;
      if (!usedRegions.has(item.macroRegion)) {
        picked.push(item);
        usedRegions.add(item.macroRegion);
      }
    }
    if (picked.length < 6) {
      const pickedIds = new Set(picked.map((p) => p.id));
      for (const item of pool) {
        if (picked.length >= 6) break;
        if (!pickedIds.has(item.id)) picked.push(item);
      }
    }
    return picked;
  }, [artifacts, excludeIds]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [loadedIds, setLoadedIds] = useState({});

  // Preload hero plates and gently crossfade every 4.8s
  useEffect(() => {
    if (plates.length === 0) return;
    plates.forEach((p) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => setLoadedIds((prev) => ({ ...prev, [p.id]: true }));
      img.src = resolveRelicImageUrl(p);
    });
    if (plates.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % plates.length);
    }, 4800);
    return () => clearInterval(timer);
  }, [plates]);

  const totalCount = artifacts.length || 365;

  return (
    <div className={`w-full max-w-sm mx-auto flex flex-col items-center select-none ${className}`}>
      {/* Archival Eyebrow */}
      <div className="mb-3 px-3 py-0.5 rounded-full bg-[#d4af37]/10 border border-[#d4af37]/35 text-[9px] font-mono font-bold tracking-[0.2em] text-[#e5c470] uppercase">
        Daily Archaeology Puzzle
      </div>

      {/* Matted Obsidian & Gold Gallery Plate Frame */}
      <div
        className="relative w-full h-44 rounded-2xl overflow-hidden border border-[#d4af37]/40 bg-[#080706] shadow-[0_14px_38px_rgba(0,0,0,0.75)]"
        style={{ boxShadow: 'inset 0 0 0 6px #14120f, 0 14px 38px rgba(0,0,0,0.75)' }}
      >
        {/* Inner Hairline Gold Matting Border */}
        <div className="absolute inset-[6px] rounded-[11px] border border-[#d4af37]/25 pointer-events-none z-20" />

        {/* Crossfading Museum Plates */}
        {plates.length > 0 && loadedIds[plates[activeIdx]?.id] ? (
          plates.map((plate, idx) => (
            <img
              key={plate.id}
              src={resolveRelicImageUrl(plate)}
              alt="Curated museum treasure"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedIds((prev) => ({ ...prev, [plate.id]: true }))}
              className={`absolute inset-[6px] w-[calc(100%-12px)] h-[calc(100%-12px)] object-contain bg-[#080706] transition-opacity duration-1000 ease-in-out ${
                idx === activeIdx ? 'opacity-95 z-10' : 'opacity-0 z-0'
              }`}
            />
          ))
        ) : (
          <div className="absolute inset-[6px] rounded-[10px] bg-gradient-to-br from-[#16130f] via-[#1d1912] to-[#110f0c] flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-[#d4af37]/30 border-t-[#d4af37] animate-spin" />
          </div>
        )}

        {/* Soft Bottom Vignette + Static Archival Caption Bar */}
        <div className="absolute inset-x-[6px] bottom-[6px] h-16 bg-gradient-to-t from-[#0c0b0a] via-[#0c0b0a]/70 to-transparent pointer-events-none z-20" />
        <div className="absolute bottom-2.5 inset-x-3 z-30 pointer-events-none">
          <div className="px-2 py-1 rounded-md bg-[#0c0b0a]/85 border border-[#d4af37]/30 text-[8.5px] font-mono font-semibold tracking-[0.07em] text-[#e5c470] uppercase text-center whitespace-nowrap truncate backdrop-blur-sm">
            World Treasures • 3000 BCE – 1900 CE
          </div>
        </div>
      </div>
    </div>
  );
}

export default MuseumGalleryHero;
