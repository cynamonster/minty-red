import React, { useState, useMemo } from 'react';
import { Anchor, BookOpen, Lock, X, Check } from 'lucide-react';
import { getAccessibleColorName, LAYOUT_METADATA } from '../datasets/flags';

// ============================================================================
// Flag Preloader Cache
// ============================================================================

const preloadedFlagUrls = new Set();

export function preloadFlag(flag) {
  if (!flag || typeof Image === 'undefined') return;
  const imageSrc = flag.image || `/images/flags/${flag.id}.svg`;
  const fallbackSrc = `https://flagcdn.com/${flag.id}.svg`;

  if (!preloadedFlagUrls.has(imageSrc)) {
    preloadedFlagUrls.add(imageSrc);
    const img = new Image();
    img.src = imageSrc;
    img.onerror = () => {
      if (!preloadedFlagUrls.has(fallbackSrc)) {
        preloadedFlagUrls.add(fallbackSrc);
        const fallback = new Image();
        fallback.src = fallbackSrc;
      }
    };
  }
}

// ============================================================================
// 1. Flag Graphic (Horizontal Ensign)
// ============================================================================

export function FlagGraphic({ flag, size = 'md', className = '' }) {
  if (!flag) return null;
  const imageSrc = flag.image || `/images/flags/${flag.id}.svg`;
  const fallbackSrc = `https://flagcdn.com/${flag.id}.svg`;
  const sizeClass =
    size === 'sm'
      ? 'w-14 h-10'
      : size === 'lg'
      ? 'w-28 h-20 sm:w-32 sm:h-22'
      : 'w-24 h-16 sm:w-28 sm:h-18';

  return (
    <div className={`flex items-center justify-center relative shrink-0 ${className}`}>
      <div className={`${sizeClass} flex items-center justify-center shrink-0`}>
        <img
          src={imageSrc}
          alt={`Flag of ${flag.country}`}
          onError={(e) => {
            if (e.currentTarget.src !== fallbackSrc) {
              e.currentTarget.src = fallbackSrc;
            }
          }}
          className="max-w-full max-h-full object-contain rounded-md shadow-xl border border-amber-400/70"
          loading="eager"
          decoding="sync"
        />
      </div>
    </div>
  );
}

// ============================================================================
// 2. Enlarged Hero Brass Spyglass Lens (Proportional Color Donut Chart)
// ============================================================================

function getContrastLabelColor(hex) {
  const clean = (hex || '#000000').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#050a14' : '#ffffff';
}

export function SpyglassLensDisplay({ target, sizeClass = 'w-36 h-36 sm:w-44 sm:h-44' }) {
  if (!target) return null;

  const colors = target.colors && target.colors.length > 0 ? target.colors : ['#38bdf8'];
  const proportions = target.proportions && target.proportions.length > 0 ? target.proportions : [1];
  const total = proportions.reduce((a, b) => a + b, 0) || 1;

  const cx = 50;
  const cy = 50;
  const r = 38.5;
  const innerR = 16;
  const labelR = (r + innerR) / 2;

  let accumulatedAngle = 0;
  const slices = colors.map((color, i) => {
    const fraction = proportions[i] / total;
    const pct = Math.round(fraction * 100);
    const startAngle = accumulatedAngle;
    const endAngle = accumulatedAngle + fraction * 360;
    const midAngle = (startAngle + endAngle) / 2;
    accumulatedAngle = endAngle;

    const startRad = (startAngle - 90) * (Math.PI / 180);
    const endRad = (endAngle - 90) * (Math.PI / 180);
    const midRad = (midAngle - 90) * (Math.PI / 180);

    const x1o = cx + r * Math.cos(startRad);
    const y1o = cy + r * Math.sin(startRad);
    const x2o = cx + r * Math.cos(endRad);
    const y2o = cy + r * Math.sin(endRad);
    const x2i = cx + innerR * Math.cos(endRad);
    const y2i = cy + innerR * Math.sin(endRad);
    const x1i = cx + innerR * Math.cos(startRad);
    const y1i = cy + innerR * Math.sin(startRad);

    const largeArc = fraction > 0.5 ? 1 : 0;
    const d = [
      `M ${x1o} ${y1o}`,
      `A ${r} ${r} 0 ${largeArc} 1 ${x2o} ${y2o}`,
      `L ${x2i} ${y2i}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x1i} ${y1i}`,
      'Z',
    ].join(' ');

    return {
      color,
      d,
      pct,
      lx: cx + labelR * Math.cos(midRad),
      ly: cy + labelR * Math.sin(midRad),
      labelColor: getContrastLabelColor(color),
    };
  });

  return (
    <div className="flex items-center justify-center relative select-none">
      <div className={`${sizeClass} aspect-square shrink-0 flex items-center justify-center`}>
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full aspect-square block drop-shadow-[0_10px_24px_rgba(0,0,0,0.75)]"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Flag color proportion spyglass"
        >
          <defs>
            <radialGradient id="spyglassOuterBevelV3" cx="30%" cy="25%" r="75%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="22%" stopColor="#f59e0b" />
              <stop offset="52%" stopColor="#b45309" />
              <stop offset="82%" stopColor="#78350f" />
              <stop offset="100%" stopColor="#451a03" />
            </radialGradient>

            <linearGradient id="spyglassInnerBevelV3" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#92400e" />
              <stop offset="50%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#451a03" />
            </linearGradient>

            <radialGradient id="spyglassLensGlareV3" cx="32%" cy="28%" r="65%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="35%" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="70%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.18" />
            </radialGradient>

            <clipPath id="spyglassLensClipV3">
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>

          {/* Heavy Outer Brass Bevel Ring */}
          <circle
            cx={cx}
            cy={cy}
            r="48.5"
            fill="url(#spyglassOuterBevelV3)"
            stroke="#291203"
            strokeWidth="1"
          />

          {/* Inner Brass Bevel Rim */}
          <circle
            cx={cx}
            cy={cy}
            r="44.8"
            fill="#040914"
            stroke="url(#spyglassInnerBevelV3)"
            strokeWidth="1.2"
          />

          {/* Nautical Compass Micro-Ticks */}
          <circle
            cx={cx}
            cy={cy}
            r="41.8"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="0.8"
            strokeDasharray="1.2 2.2"
            opacity="0.65"
          />

          {/* Deep Navy Lens Housing */}
          <circle
            cx={cx}
            cy={cy}
            r="39.3"
            fill="#030712"
            stroke="#78350f"
            strokeWidth="0.8"
          />

          {/* Proportional Color Donut Slices & Percentage Labels */}
          <g clipPath="url(#spyglassLensClipV3)">
            {slices.length === 1 ? (
              <>
                <circle cx={cx} cy={cy} r={r} fill={slices[0].color} />
                <text
                  x={cx}
                  y={cy - (r + innerR) / 2 + 1.5}
                  textAnchor="middle"
                  fill={slices[0].labelColor}
                  fontSize="4.6"
                  fontWeight="800"
                  fontFamily="ui-monospace, monospace"
                >
                  100%
                </text>
              </>
            ) : (
              slices.map((slice, idx) => (
                <g key={idx}>
                  <path
                    d={slice.d}
                    fill={slice.color}
                    stroke="#050a14"
                    strokeWidth="0.9"
                  />
                  {slice.pct >= 8 && (
                    <text
                      x={slice.lx}
                      y={slice.ly + 1.5}
                      textAnchor="middle"
                      fill={slice.labelColor}
                      fontSize="4.6"
                      fontWeight="800"
                      fontFamily="ui-monospace, monospace"
                      pointerEvents="none"
                    >
                      {slice.pct}%
                    </text>
                  )}
                </g>
              ))
            )}
          </g>

          {/* Center Brass-Rimmed Color Count Hub */}
          <circle
            cx={cx}
            cy={cy}
            r={innerR}
            fill="#050b16"
            stroke="#d97706"
            strokeWidth="0.9"
          />
          <text
            x={cx}
            y={cy - 1.2}
            textAnchor="middle"
            fill="#fbbf24"
            fontSize="8.5"
            fontWeight="900"
            fontFamily="ui-monospace, monospace"
          >
            {colors.length}
          </text>
          <text
            x={cx}
            y={cy + 5.5}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="3.6"
            fontWeight="700"
            letterSpacing="0.4"
            fontFamily="ui-sans-serif, sans-serif"
          >
            {colors.length === 1 ? 'COLOR' : 'COLORS'}
          </text>

          {/* Precision Brass Lens Retaining Ring */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#d97706"
            strokeWidth="1"
            opacity="0.9"
          />

          {/* Convex Optical Glass Glare Overlay */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="url(#spyglassLensGlareV3)"
            pointerEvents="none"
          />

          {/* Specular Glass Edge Highlight */}
          <circle
            cx={cx}
            cy={cy}
            r={r - 0.5}
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="0.6"
            pointerEvents="none"
          />
        </svg>
      </div>
    </div>
  );
}

// ============================================================================
// 3. Monochrome Geometric Layout Silhouette (Optional Tactical Clue)
// ============================================================================

export function LayoutSilhouetteIcon({ layout = 'complex', className = 'w-8 h-5' }) {
  const stroke = '#fbbf24';
  const fillLight = 'rgba(251, 191, 36, 0.28)';
  const fillStrong = 'rgba(251, 191, 36, 0.62)';

  return (
    <svg
      viewBox="0 0 36 24"
      className={`${className} shrink-0 rounded-[3px] border border-amber-400/60 bg-[#050c17]`}
      aria-hidden="true"
    >
      {layout === 'tricolor_v' && (
        <>
          <rect x="0" y="0" width="12" height="24" fill={fillStrong} />
          <rect x="12" y="0" width="12" height="24" fill={fillLight} />
          <line x1="12" y1="0" x2="12" y2="24" stroke={stroke} strokeWidth="0.9" />
          <line x1="24" y1="0" x2="24" y2="24" stroke={stroke} strokeWidth="0.9" />
        </>
      )}
      {layout === 'tricolor_h' && (
        <>
          <rect x="0" y="0" width="36" height="8" fill={fillStrong} />
          <rect x="0" y="8" width="36" height="8" fill={fillLight} />
          <line x1="0" y1="8" x2="36" y2="8" stroke={stroke} strokeWidth="0.9" />
          <line x1="0" y1="16" x2="36" y2="16" stroke={stroke} strokeWidth="0.9" />
        </>
      )}
      {layout === 'bicolor' && (
        <>
          <rect x="0" y="0" width="36" height="12" fill={fillStrong} />
          <line x1="0" y1="12" x2="36" y2="12" stroke={stroke} strokeWidth="1" />
        </>
      )}
      {layout === 'nordic_cross' && (
        <>
          <rect x="10" y="0" width="5" height="24" fill={fillStrong} stroke={stroke} strokeWidth="0.7" />
          <rect x="0" y="9.5" width="36" height="5" fill={fillStrong} stroke={stroke} strokeWidth="0.7" />
        </>
      )}
      {layout === 'cross' && (
        <>
          <rect x="15.5" y="3" width="5" height="18" fill={fillStrong} stroke={stroke} strokeWidth="0.7" />
          <rect x="9" y="9.5" width="18" height="5" fill={fillStrong} stroke={stroke} strokeWidth="0.7" />
        </>
      )}
      {layout === 'canton' && (
        <>
          <rect x="0" y="0" width="16" height="12" fill={fillStrong} stroke={stroke} strokeWidth="0.9" />
          <line x1="16" y1="4" x2="36" y2="4" stroke={stroke} strokeWidth="0.7" opacity="0.6" />
          <line x1="16" y1="8" x2="36" y2="8" stroke={stroke} strokeWidth="0.7" opacity="0.6" />
          <line x1="0" y1="16" x2="36" y2="16" stroke={stroke} strokeWidth="0.7" opacity="0.6" />
          <line x1="0" y1="20" x2="36" y2="20" stroke={stroke} strokeWidth="0.7" opacity="0.6" />
        </>
      )}
      {layout === 'chevron' && (
        <>
          <polygon points="0,0 16,12 0,24" fill={fillStrong} stroke={stroke} strokeWidth="0.9" />
          <line x1="16" y1="12" x2="36" y2="12" stroke={stroke} strokeWidth="0.9" opacity="0.75" />
        </>
      )}
      {layout === 'disk' && (
        <circle cx="18" cy="12" r="6" fill={fillStrong} stroke={stroke} strokeWidth="1" />
      )}
      {layout === 'diagonal' && (
        <>
          <polygon points="0,24 36,0 36,6 6,24" fill={fillStrong} />
          <line x1="0" y1="24" x2="36" y2="0" stroke={stroke} strokeWidth="1.2" />
        </>
      )}
      {layout === 'complex' && (
        <>
          <polygon points="18,4 29,12 18,20 7,12" fill={fillLight} stroke={stroke} strokeWidth="0.9" />
          <circle cx="18" cy="12" r="3.2" fill={fillStrong} stroke={stroke} strokeWidth="0.7" />
        </>
      )}
    </svg>
  );
}

// ============================================================================
// 4. Proportional Color Breakdown Bar & Accessible Chips
// ============================================================================

export function ColorBreakdownBar({ target, showChips = true, compact = false }) {
  if (!target || !target.colors?.length) return null;
  const total = target.proportions.reduce((a, b) => a + b, 0) || 1;

  // Group chips that resolve to the same accessible color family name (e.g. near-white cream + white)
  const groupedChips = [];
  const byName = new Map();
  target.colors.forEach((hex, i) => {
    const pct = (target.proportions[i] / total) * 100;
    const label = getAccessibleColorName(hex);
    if (byName.has(label)) {
      byName.get(label).pct += pct;
    } else {
      const entry = { label, hex, pct };
      byName.set(label, entry);
      groupedChips.push(entry);
    }
  });

  return (
    <div className="w-full space-y-1.5">
      <div className="w-full h-2.5 rounded-full overflow-hidden flex border border-amber-900/60 bg-slate-950 shadow-inner">
        {target.colors.map((hex, i) => {
          const pct = (target.proportions[i] / total) * 100;
          return (
            <div
              key={`${hex}-${i}`}
              style={{ width: `${pct}%`, backgroundColor: hex }}
              className="h-full border-r border-black/30 last:border-r-0"
              title={`${getAccessibleColorName(hex)} ${Math.round(pct)}%`}
            />
          );
        })}
      </div>

      {showChips && (
        <div className={`flex flex-wrap items-center justify-center gap-1 ${compact ? 'pt-0' : 'pt-0.5'}`}>
          {groupedChips.map((chip) => (
            <span
              key={`chip-${chip.label}`}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/90 border border-slate-700/80 text-[10px] font-sans text-slate-200 leading-none"
            >
              <span
                className="w-2 h-2 rounded-full border border-white/30 shrink-0"
                style={{ backgroundColor: chip.hex }}
              />
              <span className="font-medium">{chip.label}</span>
              <span className="text-amber-300 font-mono-code font-bold">{Math.round(chip.pct)}%</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. Compact Masthead Yardarm Pennants (Inline Rigging)
// ============================================================================

function YardarmPennant({ index, isCurrent, isPast, result }) {
  if (!isPast) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center transition-all ${
          isCurrent ? 'scale-110' : 'opacity-40'
        }`}
        title={`Station ${index + 1}`}
      >
        <div
          className={`w-2 h-2 rounded-full border transition-all ${
            isCurrent
              ? 'border-amber-300 bg-amber-400 shadow-sm shadow-amber-400/70 animate-pulse'
              : 'border-slate-700 bg-slate-900'
          }`}
        />
        <div className="w-[1px] h-1 bg-amber-700/60" />
        <div
          className={`w-4 h-3 rounded border flex items-center justify-center text-[8px] font-mono-code ${
            isCurrent
              ? 'border-amber-400/80 bg-amber-950/60 text-amber-300 font-bold'
              : 'border-dashed border-slate-700 text-slate-500'
          }`}
        >
          {index + 1}
        </div>
      </div>
    );
  }

  if (!result || !result.correct) {
    return (
      <div
        className="relative flex flex-col items-center animate-in zoom-in-75 duration-200"
        title={`Station ${index + 1}: Missed (${result?.target?.country || 'Timeout'})`}
      >
        <div className="w-2 h-2 rounded-full border border-rose-500 bg-rose-950" />
        <div className="w-[1px] h-1 bg-rose-700" />
        <div className="w-4 h-3.5 rounded bg-rose-950/90 border border-rose-500/80 flex items-center justify-center text-rose-400 text-[9px] font-bold">
          ✕
        </div>
      </div>
    );
  }

  const target = result.target;
  const colors = target?.colors || ['#38bdf8'];
  const proportions = target?.proportions || [1];
  const sum = proportions.reduce((a, b) => a + b, 0) || 1;
  const clipId = `yardarm-clip-v3-${index}-${target?.id || 'x'}`;

  return (
    <div
      className="relative flex flex-col items-center animate-in zoom-in-75 duration-300"
      title={`Station ${index + 1}: ${target?.country || 'Identified'}`}
    >
      <div className="w-2 h-2 rounded-full border border-amber-300 bg-amber-500" />
      <div className="w-[1px] h-1 bg-amber-400/90" />
      <svg
        viewBox="0 0 34 20"
        className="w-6 h-3.5 origin-left pennant-flutter"
        style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))' }}
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M 0,0 L 32,0 L 24,10 L 32,20 L 0,20 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {colors.map((c, idx) => {
            let offset = 0;
            for (let j = 0; j < idx; j++) offset += proportions[j];
            const x = (offset / sum) * 32;
            const w = (proportions[idx] / sum) * 32 + 0.5;
            return <rect key={idx} x={x} y="0" width={w} height="20" fill={c} />;
          })}
        </g>
        <path
          d="M 0,0 L 32,0 L 24,10 L 32,20 L 0,20 Z"
          fill="none"
          stroke={result.usedClue ? '#fbbf24' : '#050a14'}
          strokeWidth="1.2"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}

export function YardarmRigging({
  totalRounds,
  currentIndex,
  history,
  isInfinite = false,
  voyageNumber = null,
  strikes = 0,
  compact = false,
}) {
  const correctCount = history.filter((h) => h.correct).length;
  const isFullDress = !isInfinite && correctCount === totalRounds && history.length === totalRounds;

  const slots = [];
  if (isInfinite) {
    const windowSize = 7;
    const end = Math.max(currentIndex + 1, history.length);
    const start = Math.max(0, end - windowSize);
    for (let i = start; i < end; i++) slots.push(i);
  } else {
    for (let i = 0; i < totalRounds; i++) slots.push(i);
  }

  return (
    <div className={compact ? 'w-full' : 'w-full bg-[#08121f] border border-amber-900/50 rounded-2xl p-2.5 shadow-xl'}>
      {!compact && (
        <div className="flex items-center justify-between text-[10px] font-mono-code uppercase tracking-wider mb-1.5 px-0.5">
          <span className="flex items-center gap-1.5 font-bold text-amber-400">
            <Anchor className="w-3 h-3 text-amber-400" />
            {isFullDress ? (
              <span className="text-amber-300 font-bold">DRESSED SHIP</span>
            ) : isInfinite ? (
              'Infinite Sea Patrol'
            ) : voyageNumber ? (
              `Daily Voyage #${voyageNumber}`
            ) : (
              '1v1 Admiralty Dispatch'
            )}
          </span>
          <span className="text-amber-200/80">
            {isInfinite ? (
              <>
                Flags: <strong className="text-white">{correctCount}</strong> • Fouls:{' '}
                <strong className={strikes >= 2 ? 'text-rose-400' : 'text-amber-300'}>
                  {strikes}/3
                </strong>
              </>
            ) : (
              <>
                Flags: <strong className="text-white">{correctCount}</strong>/{totalRounds}
              </>
            )}
          </span>
        </div>
      )}

      <div className="relative w-full py-1 px-2.5 flex items-center justify-between min-h-[32px] bg-[#050c17] rounded-xl border border-amber-900/40">
        <div className="absolute left-2 right-2 top-2 h-[2px] bg-gradient-to-r from-amber-800 via-amber-400 to-amber-800 rounded-full" />
        {slots.map((idx) => {
          const isPast = idx < history.length;
          const isCurrent = idx === currentIndex && !isPast;
          const result = isPast ? history[idx] : null;
          return (
            <YardarmPennant
              key={idx}
              index={idx}
              isCurrent={isCurrent}
              isPast={isPast}
              result={result}
            />
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 6. Compact Bourdon Steam Pressure Strip (Mobile-Optimized Timer)
// ============================================================================

export function BourdonSteamStrip({ timeLeft, maxTime, cluePenalty = 0 }) {
  const frac = Math.max(0, Math.min(1, timeLeft / maxTime));
  const isCritical = timeLeft <= 5 && timeLeft > 0;
  const isWarning = timeLeft <= 10 && !isCritical;
  const projectedYield = Math.max(150, Math.round(500 + 500 * frac) - cluePenalty);

  return (
    <div className="w-full space-y-1">
      <div className="flex items-center justify-between text-[10px] font-mono-code px-0.5">
        <span className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              isCritical
                ? 'bg-rose-500 animate-ping'
                : isWarning
                ? 'bg-amber-400'
                : 'bg-sky-400'
            }`}
          />
          <span className={isCritical ? 'text-rose-400 font-bold' : isWarning ? 'text-amber-300' : 'text-slate-300'}>
            {timeLeft.toFixed(1)}s
          </span>
        </span>
        <span className="text-amber-300 font-bold">
          +{projectedYield} PTS POTENTIAL
        </span>
      </div>

      <div className="h-3.5 rounded-full bg-[#030710] border border-amber-600/80 p-0.5 relative overflow-hidden shadow-inner">
        <div
          className={`h-full rounded-full transition-all duration-75 relative ${
            isCritical
              ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-amber-500 animate-pulse'
              : isWarning
              ? 'bg-gradient-to-r from-rose-600 via-amber-500 to-amber-300'
              : 'bg-gradient-to-r from-rose-600 via-amber-400 to-sky-400'
          }`}
          style={{ width: `${frac * 100}%` }}
        >
          <div className="absolute right-0 top-0 bottom-0 w-1.5 bg-white/90 rounded-r-full" />
        </div>
        <div className="absolute inset-0 tube-glass-sheen pointer-events-none" />
      </div>
    </div>
  );
}

// ============================================================================
// 7. Admiralty Flag Codex Modal (Collection Retention Meta-Game)
// ============================================================================

export function FlagCodexModal({ isOpen, onClose, dataset, discoveredIds = [] }) {
  const [continentFilter, setContinentFilter] = useState('All');
  const [selectedFlag, setSelectedFlag] = useState(null);

  const discoveredSet = useMemo(() => new Set(discoveredIds), [discoveredIds]);
  const continents = ['All', 'Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania'];

  const filteredFlags = useMemo(() => {
    const base =
      continentFilter === 'All'
        ? dataset
        : dataset.filter((f) => f.continent === continentFilter);
    return [...base].sort((a, b) => {
      const aFound = discoveredSet.has(a.id) ? 0 : 1;
      const bFound = discoveredSet.has(b.id) ? 0 : 1;
      if (aFound !== bFound) return aFound - bFound;
      return a.country.localeCompare(b.country);
    });
  }, [dataset, continentFilter, discoveredSet]);

  if (!isOpen) return null;

  const totalDiscovered = discoveredSet.size;
  const pct = Math.round((totalDiscovered / Math.max(1, dataset.length)) * 100);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[84dvh] bg-[#07111e] border border-amber-700/60 rounded-3xl p-4 shadow-2xl flex flex-col font-sans text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-amber-900/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white tracking-wide uppercase font-naval">
                Admiralty Flag Codex
              </h3>
              <p className="text-[11px] text-amber-300/90 font-mono-code">
                {totalDiscovered} / {dataset.length} Vessels Logged ({pct}%)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close Flag Codex"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Continent Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-2.5 shrink-0 no-scrollbar">
          {continents.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setContinentFilter(c);
                setSelectedFlag(null);
              }}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap border transition-colors ${
                continentFilter === c
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:border-amber-500/50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Selected Flag Detail Drawer */}
        {selectedFlag && (
          <div className="mb-2.5 p-3 rounded-2xl bg-[#040914] border border-amber-500/40 space-y-2 shrink-0">
            <div className="flex items-center gap-3">
              <FlagGraphic flag={selectedFlag} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-white truncate">{selectedFlag.country}</div>
                <div className="text-[10px] font-mono-code text-amber-300">
                  {selectedFlag.continent} • {LAYOUT_METADATA[selectedFlag.layout]?.label || 'Ensign'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFlag(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">{selectedFlag.trivia}</p>
            <ColorBreakdownBar target={selectedFlag} showChips compact />
          </div>
        )}

        {/* Flag Grid */}
        <div className="grid grid-cols-3 gap-2 overflow-y-auto pr-1 flex-1">
          {filteredFlags.map((flag) => {
            const unlocked = discoveredSet.has(flag.id);
            return (
              <button
                key={flag.id}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && setSelectedFlag(flag)}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                  unlocked
                    ? selectedFlag?.id === flag.id
                      ? 'bg-amber-500/15 border-amber-400'
                      : 'bg-slate-900/80 border-amber-900/50 hover:border-amber-500/60'
                    : 'bg-slate-950/60 border-slate-800/70 opacity-50 cursor-default'
                }`}
              >
                {unlocked ? (
                  <>
                    <div className="w-12 h-8 flex items-center justify-center relative">
                      <img
                        src={flag.image}
                        alt={flag.country}
                        className="max-w-full max-h-full object-contain rounded-[3px] border border-white/15"
                        loading="lazy"
                      />
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-100 leading-tight line-clamp-1">
                      {flag.country}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-8 rounded-[3px] bg-slate-900 border border-dashed border-slate-700 flex items-center justify-center">
                      <Lock className="w-3.5 h-3.5 text-slate-600" />
                    </div>
                    <span className="text-[10px] font-mono-code text-slate-500">Unlogged</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
