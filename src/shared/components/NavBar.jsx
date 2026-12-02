import React, { useState } from 'react';
import { Volume2, VolumeX, Home, Flame } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

export function NavBar({ title, onHome, streak = 0, subtitle, theme = 'default' }) {
  const [muted, setMuted] = useState(soundEngine.isMuted());

  const handleToggleSound = () => {
    const isMutedNow = soundEngine.toggleMute();
    setMuted(isMutedNow);
    if (!isMutedNow) {
      soundEngine.playTap();
    }
  };

  const hasStreak = typeof streak === 'number' ? streak > 0 : Boolean(streak && streak !== '0' && streak !== '0x');
  const isObsidian = theme === 'obsidian';
  const isCartographic = theme === 'cartographic';

  return (
    <header
      className={`w-full max-w-md mx-auto px-4 py-3 flex items-center justify-between border-b backdrop-blur z-30 font-sans ${
        isObsidian
          ? 'border-[#d4af37]/20 bg-[#13110e]/90'
          : isCartographic
          ? 'border-[#243b55] bg-[#0d1b2a]/95'
          : 'border-slate-800/80 bg-slate-950/40'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              soundEngine.playTap();
              onHome();
            }
          }}
          className={`p-1.5 rounded-lg border transition-colors ${
            isObsidian
              ? 'bg-[#171512] border-[#302a21] text-[#a89f91] hover:text-[#e5c470] hover:border-[#d4af37]/60'
              : isCartographic
              ? 'bg-[#13263b] border-[#2c4766] text-[#8da9c4] hover:text-[#f4f1ea] hover:border-[#e76f51]/60'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-sky-400 hover:border-sky-500/50'
          }`}
          title="Back to Minty.red Arcade"
          aria-label="Back to Minty.red Arcade"
        >
          <Home className="w-4 h-4" />
        </a>
        <div>
          {title && (
            <h1
              className={
                isObsidian
                  ? 'text-base font-extrabold tracking-[0.14em] text-[#e5c470] uppercase flex items-center gap-1.5'
                  : isCartographic
                  ? 'text-base font-black tracking-wide text-[#f4f1ea] uppercase flex items-center gap-1.5'
                  : 'text-base font-black tracking-tight text-white uppercase flex items-center gap-1.5'
              }
              style={
                isObsidian
                  ? { fontFamily: "'Cinzel', Georgia, serif" }
                  : isCartographic
                  ? { fontFamily: "'Playfair Display', Georgia, serif" }
                  : undefined
              }
            >
              {title}
            </h1>
          )}
          {subtitle && (
            <p
              className={`text-[10px] font-medium tracking-wide uppercase ${
                isObsidian
                  ? 'font-mono text-[#a89f91]'
                  : isCartographic
                  ? 'font-mono text-[#8da9c4]'
                  : 'text-slate-400'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {hasStreak && (
          <div
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-bold ${
              isObsidian
                ? 'bg-[#d4af37]/10 border-[#d4af37]/35 text-[#e5c470] font-mono'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}
          >
            <Flame
              className={`w-3.5 h-3.5 ${
                isObsidian
                  ? 'text-[#d4af37] fill-[#d4af37]'
                  : 'text-amber-500 fill-amber-500 animate-pulse'
              }`}
            />
            <span>{streak}</span>
          </div>
        )}

        <button
          onClick={handleToggleSound}
          className={`p-1.5 rounded-lg border transition-colors ${
            isObsidian
              ? 'bg-[#171512] border-[#302a21] text-[#a89f91] hover:text-[#e5c470] hover:border-[#d4af37]/60'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? (
            <VolumeX className={`w-4 h-4 ${isObsidian ? 'text-[#6c6458]' : 'text-slate-500'}`} />
          ) : (
            <Volume2 className={`w-4 h-4 ${isObsidian ? 'text-[#e5c470]' : 'text-sky-400'}`} />
          )}
        </button>
      </div>
    </header>
  );
}
