import React from 'react';
import { Sparkles, ArrowRight, Gamepad2, Compass, TrainFront, Orbit, Anchor, RotateCcwClock, DiagramFlowVertical, CheckCircle2 } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { PUBLIC_GAMES } from '../utils/environment';
import { trackNextGameClick } from '../analytics/analyticsService';
import { getGameStats } from '../storage/playerStorage';

const ALL_GAMES = [
  {
    slug: 'orbitdrop',
    title: 'OrbitDrop',
    subtitle: 'Micro-Gravity Slingshot',
    badge: 'Popular',
    icon: Orbit,
    accent: 'from-sky-500/20 to-cyan-500/20 border-sky-500/30 text-sky-400',
  },
  {
    slug: 'ethnos',
    title: 'Ethnos',
    subtitle: 'Micro Ethnoguesser',
    badge: 'Viral',
    icon: Sparkles,
    accent: 'from-amber-500/20 to-orange-500/20 border-amber-500/30 text-amber-400',
  },
  {
    slug: 'flagship',
    title: 'Flagship',
    subtitle: 'Flag Identification',
    badge: 'Trending',
    icon: Anchor,
    accent: 'from-amber-500/20 to-sky-500/20 border-amber-500/30 text-amber-400',
  },
  {
    slug: 'bearings',
    title: 'Bearings',
    subtitle: 'Tactile Compass Blitz',
    badge: 'Precision',
    icon: Compass,
    accent: 'from-sky-500/20 to-teal-500/20 border-sky-500/30 text-sky-400',
  },
  {
    slug: 'relic',
    title: 'RELIC',
    subtitle: 'Daily Archaeology Puzzle',
    badge: 'Archive',
    icon: RotateCcwClock,
    accent: 'from-amber-500/15 to-yellow-600/15 border-[#d4af37]/35 text-[#e5c470]',
  },
  {
    slug: 'metro',
    title: 'METRO',
    subtitle: 'Spot cities by their subway maps',
    badge: 'Lab',
    icon: TrainFront,
    accent: 'from-cyan-500/20 to-teal-500/20 border-cyan-500/30 text-cyan-400',
  },
  {
    slug: 'roots',
    title: 'Roots',
    subtitle: 'Name where last names come from',
    badge: 'Lab',
    icon: DiagramFlowVertical,
    accent: 'from-emerald-500/20 to-teal-500/20 border-emerald-500/30 text-emerald-400',
  },
];

export function NextGameDrawer({ currentGameSlug, onSelectGame }) {
  // Only promote live production games, prioritizing unplayed dailies first
  const suggestions = ALL_GAMES.filter(
    (g) => g.slug !== currentGameSlug && PUBLIC_GAMES.includes(g.slug)
  )
    .map((g) => ({
      ...g,
      doneToday: Boolean(getGameStats(g.slug)?.todayCompleted),
    }))
    .sort((a, b) => Number(a.doneToday) - Number(b.doneToday));

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <div className="w-full mt-4 p-4 rounded-2xl bg-slate-900/90 border border-slate-800 backdrop-blur">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1.5">
          <Gamepad2 className="w-3.5 h-3.5 text-sky-400" />
          More on Minty.red
        </span>
        <span className="text-[10px] text-sky-400 font-semibold">Instant Play</span>
      </div>

      <div className="flex flex-col gap-2">
        {suggestions.map((game) => {
          const Icon = game.icon;
          return (
            <a
              key={game.slug}
              href={`/${game.slug}`}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  soundEngine.playTap();
                  trackNextGameClick(currentGameSlug, game.slug);
                  onSelectGame(game.slug);
                }
              }}
              className={`w-full p-2.5 rounded-xl bg-gradient-to-r ${game.accent} border flex items-center justify-between hover:scale-[1.01] active:scale-[0.99] transition-all text-left`}
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-slate-950/60">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    {game.title}
                    {game.doneToday ? (
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-semibold inline-flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        Done
                      </span>
                    ) : (
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-slate-200 font-medium">
                        Unplayed Daily
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">{game.subtitle}</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </a>
          );
        })}
      </div>
    </div>
  );
}
