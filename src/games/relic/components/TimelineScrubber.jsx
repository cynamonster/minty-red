import React, { useState, useRef } from 'react';
import { formatYear } from '../datasets/artifacts';
import { soundEngine } from '../../../shared/audio/soundEngine';
import { Keyboard, Delete, Check, X } from 'lucide-react';

export const MIN_YEAR = -3000;
export const MAX_YEAR = 1950;

const ERA_PRESETS = [
  { label: 'Bronze Age', year: -1300 },
  { label: 'Classical', year: -300 },
  { label: 'Medieval', year: 700 },
  { label: 'Early Mod', year: 1550 },
];

/**
 * Piecewise non-linear mapping from normalized slider position [0..1] to integer year [-3000..1950].
 * Allocates higher precision to denser historical eras while cleanly skipping year 0.
 */
export function positionToYear(pos) {
  const p = Math.max(0, Math.min(1, pos));
  let raw;
  if (p <= 0.25) {
    raw = -3000 + (p / 0.25) * 2500;
  } else if (p <= 0.6) {
    raw = -500 + ((p - 0.25) / 0.35) * 1500;
  } else {
    raw = 1000 + ((p - 0.6) / 0.4) * 950;
  }
  let year = Math.round(raw);
  if (year === 0) year = raw >= 0 ? 1 : -1;
  return Math.max(MIN_YEAR, Math.min(MAX_YEAR, year));
}

export function yearToPosition(year) {
  if (year === null || year === undefined || Number.isNaN(year)) return 0.367;
  const clamped = Math.max(MIN_YEAR, Math.min(MAX_YEAR, year));
  if (clamped <= -500) {
    return ((clamped + 3000) / 2500) * 0.25;
  }
  if (clamped <= 1000) {
    return 0.25 + ((clamped + 500) / 1500) * 0.35;
  }
  return 0.6 + ((clamped - 1000) / 950) * 0.4;
}

export function nudgeYear(currentYear, delta) {
  const base = currentYear === null || currentYear === undefined ? 1 : currentYear;
  let next = base + delta;
  if (base < 0 && next >= 0) next += 1;
  else if (base > 0 && next <= 0) next -= 1;
  if (next === 0) next = delta > 0 ? 1 : -1;
  return Math.max(MIN_YEAR, Math.min(MAX_YEAR, next));
}

const ZERO_SPLIT_PCT = yearToPosition(1) * 100; // ~36.67%

/**
 * Timeline Scrubber — Style 1 (Obsidian Museum Archive):
 * Antique Gold (#d4af37 / #f0d07a) for BCE vs. Cool Silver-Ivory (#e2e8f0) for CE.
 */
export function TimelineScrubber({
  value, // integer year or null if unset
  onChange,
  disabled = false,
}) {
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [padDigits, setPadDigits] = useState('');
  const [padIsBCE, setPadIsBCE] = useState(false);
  const lastCenturyTickRef = useRef(null);

  const isSet = value !== null && value !== undefined && !Number.isNaN(value);
  const isBCE = isSet && value < 0;
  const sliderVal = Math.round(yearToPosition(isSet ? value : 1) * 1000);

  const playCalClick = () => {
    if (soundEngine.playRelicPinDrop) soundEngine.playRelicPinDrop();
    else soundEngine.playTap();
  };

  const handleSliderInput = (e) => {
    if (disabled) return;
    const rawPos = Number(e.target.value) / 1000;
    const nextYear = positionToYear(rawPos);
    const centuryBucket = Math.floor(nextYear / 250);
    if (lastCenturyTickRef.current !== null && lastCenturyTickRef.current !== centuryBucket) {
      playCalClick();
    }
    lastCenturyTickRef.current = centuryBucket;
    onChange(nextYear);
  };

  const handleNudge = (delta) => {
    if (disabled) return;
    playCalClick();
    onChange(nudgeYear(isSet ? value : 1, delta));
  };

  const handlePreset = (year) => {
    if (disabled) return;
    playCalClick();
    onChange(year);
  };

  const openKeypad = () => {
    if (disabled) return;
    playCalClick();
    if (isSet) {
      setPadDigits(String(Math.abs(value)));
      setPadIsBCE(value < 0);
    } else {
      setPadDigits('');
      setPadIsBCE(false);
    }
    setKeypadOpen(true);
  };

  const handleKeypadDigit = (d) => {
    playCalClick();
    setPadDigits((prev) => {
      if (prev.length >= 4) return prev;
      return prev === '0' ? d : prev + d;
    });
  };

  const handleKeypadCommit = () => {
    const parsed = parseInt(padDigits, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      const signed = padIsBCE ? -parsed : parsed;
      const clamped = Math.max(MIN_YEAR, Math.min(MAX_YEAR, signed));
      playCalClick();
      onChange(clamped);
    }
    setKeypadOpen(false);
  };

  return (
    <div className="w-full space-y-1.5 relative select-none">
      {/* Row 1: Fine-tune nudges + Active Year Readout (Antique Gold BCE vs Silver-Ivory CE) */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleNudge(-100)}
            className="h-8 px-2 rounded-lg bg-[#171512] border border-[#2e2922] hover:border-[#d4af37]/60 text-[10px] font-mono font-bold text-[#c9bfb0] hover:text-[#f5f0e6] active:scale-95 transition-all disabled:opacity-40"
            aria-label="Subtract 100 years"
          >
            -100
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleNudge(-10)}
            className="h-8 px-2 rounded-lg bg-[#171512] border border-[#2e2922] hover:border-[#d4af37]/60 text-[10px] font-mono font-bold text-[#c9bfb0] hover:text-[#f5f0e6] active:scale-95 transition-all disabled:opacity-40"
            aria-label="Subtract 10 years"
          >
            -10
          </button>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={openKeypad}
          className={`flex-1 h-8 px-2.5 rounded-lg border font-mono font-extrabold text-xs tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all ${
            !isSet
              ? 'bg-[#161411] border-[#2e2922] text-[#a89f91]'
              : isBCE
              ? 'bg-[#d4af37]/15 border-[#d4af37]/65 text-[#f0d07a] shadow-[0_0_12px_rgba(212,175,55,0.18)]'
              : 'bg-slate-200/10 border-slate-300/45 text-slate-100 shadow-[0_0_12px_rgba(226,232,240,0.12)]'
          }`}
          title="Tap to enter exact year"
        >
          <span>{isSet ? formatYear(value) : 'SLIDE TO DATE ERA'}</span>
          <Keyboard className="w-3 h-3 opacity-60 shrink-0" />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleNudge(10)}
            className="h-8 px-2 rounded-lg bg-[#171512] border border-[#2e2922] hover:border-[#d4af37]/60 text-[10px] font-mono font-bold text-[#c9bfb0] hover:text-[#f5f0e6] active:scale-95 transition-all disabled:opacity-40"
            aria-label="Add 10 years"
          >
            +10
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleNudge(100)}
            className="h-8 px-2 rounded-lg bg-[#171512] border border-[#2e2922] hover:border-[#d4af37]/60 text-[10px] font-mono font-bold text-[#c9bfb0] hover:text-[#f5f0e6] active:scale-95 transition-all disabled:opacity-40"
            aria-label="Add 100 years"
          >
            +100
          </button>
        </div>
      </div>

      {/* Row 2: Visual Gold (BCE) vs Silver-Ivory (CE) Track + Range Scrubber */}
      <div className="relative pt-1 pb-0.5 px-0.5">
        <div className="relative h-2.5 rounded-full overflow-hidden bg-[#1a1815] border border-[#302b23] pointer-events-none">
          {/* BCE Region (Antique Gold) */}
          <div
            className="absolute inset-y-0 left-0"
            style={{
              width: `${ZERO_SPLIT_PCT}%`,
              background: 'linear-gradient(90deg, rgba(161,118,28,0.55), rgba(212,175,55,0.72))',
            }}
          />
          {/* CE Region (Cool Silver-Ivory / Slate) */}
          <div
            className="absolute inset-y-0 right-0"
            style={{
              left: `${ZERO_SPLIT_PCT}%`,
              background: 'linear-gradient(90deg, rgba(148,163,184,0.42), rgba(226,232,240,0.65))',
            }}
          />
          {/* Year 1 CE Divider Notch */}
          <div
            className="absolute inset-y-0 w-0.5 bg-[#f5f0e6] shadow-[0_0_6px_rgba(245,240,230,0.9)]"
            style={{ left: `${ZERO_SPLIT_PCT}%` }}
          />
        </div>

        <input
          type="range"
          min={0}
          max={1000}
          step={1}
          value={sliderVal}
          disabled={disabled}
          onChange={handleSliderInput}
          onPointerDown={() => {
            if (!isSet && !disabled) {
              onChange(positionToYear(sliderVal / 1000));
            }
          }}
          aria-label="Artifact creation year"
          className={`relic-timeline-range absolute inset-x-0 top-0 w-full h-5 appearance-none bg-transparent cursor-pointer z-10 ${
            isBCE ? 'relic-thumb-bce' : 'relic-thumb-ce'
          }`}
        />

        <div className="flex items-center justify-between text-[9px] font-mono text-[#78716c] mt-1 px-0.5 pointer-events-none">
          <span className="text-[#d4af37]">3000 BCE</span>
          <span className="text-[#e5e7eb] font-bold" style={{ marginLeft: '-10%' }}>1 CE</span>
          <span className="text-slate-300">1950 CE</span>
        </div>
      </div>

      {/* Row 3: 1-Tap Era Presets */}
      <div className="grid grid-cols-4 gap-1">
        {ERA_PRESETS.map((preset) => {
          const active = isSet && Math.abs(value - preset.year) <= 150;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              onClick={() => handlePreset(preset.year)}
              className={`py-1 px-1 rounded-md border text-[9px] font-mono font-bold uppercase tracking-tight transition-all active:scale-95 ${
                active
                  ? preset.year < 0
                    ? 'bg-[#d4af37]/20 border-[#d4af37]/65 text-[#f0d07a]'
                    : 'bg-slate-200/15 border-slate-300/50 text-slate-100'
                  : 'bg-[#161411] border-[#29251e] text-[#a89f91] hover:text-[#f5f0e6] hover:border-[#d4af37]/50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Optional In-App Exact-Year Keypad Modal (Obsidian & Gold) */}
      {keypadOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setKeypadOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#13110e] border border-[#d4af37]/40 p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-[#e5c470] uppercase tracking-wider">
                Exact Year Entry
              </span>
              <button
                type="button"
                onClick={() => setKeypadOpen(false)}
                className="p-1 rounded-lg text-[#a89f91] hover:text-[#f5f0e6] hover:bg-[#1e1b17]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 px-3 rounded-xl bg-[#0c0b0a] border border-[#302a21] flex items-center justify-between font-mono">
                <span className="text-lg font-black text-[#f5f0e6]">
                  {padDigits || '----'}
                </span>
                <span className={`text-xs font-bold ${padIsBCE ? 'text-[#d4af37]' : 'text-slate-200'}`}>
                  {padIsBCE ? 'BCE' : 'CE'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playCalClick();
                  setPadIsBCE((prev) => !prev);
                }}
                className={`h-11 px-3 rounded-xl border font-mono font-black text-xs uppercase transition-all ${
                  padIsBCE
                    ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#f0d07a]'
                    : 'bg-slate-200/15 border-slate-300/60 text-slate-100'
                }`}
              >
                {padIsBCE ? 'BCE' : 'CE'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadDigit(digit)}
                  className="h-11 rounded-xl bg-[#1a1713] hover:bg-[#24201a] border border-[#2e2922] text-[#f5f0e6] font-mono font-bold text-base active:scale-95 transition-all"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  playCalClick();
                  setPadDigits((prev) => prev.slice(0, -1));
                }}
                className="h-11 rounded-xl bg-[#1a1713] hover:bg-[#24201a] border border-[#2e2922] text-[#c9bfb0] flex items-center justify-center active:scale-95 transition-all"
                aria-label="Backspace"
              >
                <Delete className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleKeypadDigit('0')}
                className="h-11 rounded-xl bg-[#1a1713] hover:bg-[#24201a] border border-[#2e2922] text-[#f5f0e6] font-mono font-bold text-base active:scale-95 transition-all"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleKeypadCommit}
                disabled={!padDigits}
                className="h-11 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] text-[#120f09] font-black flex items-center justify-center active:scale-95 transition-all disabled:opacity-40"
                aria-label="Confirm Year"
              >
                <Check className="w-5 h-5 stroke-[3]" />
              </button>
            </div>
            <p className="text-[10px] font-mono text-[#78716c] text-center">
              Valid range: 3000 BCE – 1950 CE
            </p>
          </div>
        </div>
      )}

      <style>{`
        .relic-timeline-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          border: 2px solid #0c0b0a;
          cursor: grab;
          transition: transform 120ms ease;
        }
        .relic-timeline-range:active::-webkit-slider-thumb {
          transform: scale(1.14);
          cursor: grabbing;
        }
        .relic-thumb-bce::-webkit-slider-thumb {
          background: #d4af37;
          box-shadow: 0 0 12px rgba(212, 175, 55, 0.75);
        }
        .relic-thumb-ce::-webkit-slider-thumb {
          background: #e2e8f0;
          box-shadow: 0 0 12px rgba(226, 232, 240, 0.65);
        }
        .relic-timeline-range::-moz-range-thumb {
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          border: 2px solid #0c0b0a;
          cursor: grab;
        }
        .relic-thumb-bce::-moz-range-thumb {
          background: #d4af37;
          box-shadow: 0 0 12px rgba(212, 175, 55, 0.75);
        }
        .relic-thumb-ce::-moz-range-thumb {
          background: #e2e8f0;
          box-shadow: 0 0 12px rgba(226, 232, 240, 0.65);
        }
      `}</style>
    </div>
  );
}

export default TimelineScrubber;
