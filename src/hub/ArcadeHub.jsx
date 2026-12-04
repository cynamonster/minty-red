import React, { useState, useEffect } from 'react';
import {
  Compass,
  Sparkles,
  TrainFront,
  Flame,
  Volume2,
  VolumeX,
  Play,
  Trophy,
  ExternalLink,
  Orbit,
  RotateCcwClock,
  Anchor,
  PersonStanding,
  GamepadDirectional,
  Crown,
  DiagramFlowVertical,
  Satellite,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { soundEngine } from '../shared/audio/soundEngine';
import { getGameStats } from '../shared/storage/playerStorage';
import { isDevSite } from '../shared/utils/environment';
import { HUB_METADATA } from '../shared/data/gameMetadata';
import { useArcadePass } from '../shared/context/ArcadePassContext';

export function ArcadeHub({ onSelectGame, onOpenDashboard }) {
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [utcCountdown, setUtcCountdown] = useState('');
  const { isPassHolder, openPassModal } = useArcadePass();
  const isDev = isDevSite();

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const nextUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      const diff = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      setUtcCountdown(`${h}:${m}:${s}`);
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  // Production Games Stats
  const orbitdropStats = getGameStats('orbitdrop');
  const ethnosStats = getGameStats('ethnos');
  const bearingsRaw = getGameStats('bearings');
  const legacyBearinglock = getGameStats('bearinglock') || getGameStats('bearing_lock');
  const bearingsStats = (bearingsRaw && bearingsRaw.gamesPlayed > 0) ? bearingsRaw : legacyBearinglock;
  const flagshipRaw = getGameStats('flagship');
  const legacyFlaghex = getGameStats('flaghex');
  const flagshipStats = (flagshipRaw && flagshipRaw.gamesPlayed > 0) ? flagshipRaw : legacyFlaghex;

  // Dev Lab Games Stats
  const relicStats = getGameStats('relic');
  const metroStats = getGameStats('metro');
  const rootsStats = getGameStats('roots');

  const handleToggleSound = () => {
    const isMutedNow = soundEngine.toggleMute();
    setMuted(isMutedNow);
    if (!isMutedNow) soundEngine.playTap();
  };

  // Live production games ordered by viral daily prominence
  const liveProductionGames = [
    {
      slug: 'bearings',
      title: 'BEARINGS°',
      displayTitle: 'Bearings°',
      tagline: 'Test your mental map of the world',
      description: 'Test your mental map of the world by navigating across global landmarks, cities, and corridors on an interactive 360° precision geodesic compass dial.',
      stats: bearingsStats,
      badge: 'DAILY',
      badgeColor: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
      icon: Compass,
    },
    {
      slug: 'relic',
      title: 'RELIC',
      displayTitle: 'RELIC',
      tagline: 'Place the Origin • Date the Era',
      description: 'Five curated museum treasures each day across 3000 BCE – 1900 CE. Inspect physical lab notes, pinpoint origins on the atlas, and catalog countless world artifacts.',
      stats: relicStats,
      badge: 'DAILY',
      badgeColor: 'bg-[#d4af37]/15 text-[#e5c470] border-[#d4af37]/35',
      icon: RotateCcwClock,
    },
    {
      slug: 'roots',
      title: 'ROOTS',
      displayTitle: 'Roots',
      tagline: 'Name where last names come from',
      description: 'Pinpoint the historic homeland of 500+ global surnames. Daily 6 Surnames & Endless Migration Streak.',
      stats: rootsStats,
      badge: 'DAILY',
      badgeColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      icon: DiagramFlowVertical,
    },
    {
      slug: 'flagship',
      title: 'FLAGSHIP',
      displayTitle: 'Flagship',
      tagline: 'Flag Identification',
      description: 'Identify sovereign naval ensigns from abstract optical color signals before boiler steam pressure vents!',
      stats: flagshipStats,
      badge: 'DAILY',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      icon: Anchor,
    },
    {
      slug: 'orbitdrop',
      title: 'ORBITDROP',
      displayTitle: 'OrbitDrop',
      tagline: 'Gravity Slingshot',
      description: 'Slingshot around stars and planets while launching your probes through outer space across 5 daily rounds or infinite mode.',
      stats: orbitdropStats,
      badge: 'ARCADE',
      badgeColor: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
      icon: Orbit,
    },
  ];

  // Coming Soon games in active pipeline (Ethnos is dev-only while in revision)
  const comingSoonGames = [
    ...(isDev
      ? [
          {
            slug: 'ethnos',
            title: 'ETHNOS',
            displayTitle: 'Ethnos',
            tagline: 'Guess where faces come from',
            description: 'Pulled from production for dataset, UX, and monetization overhaul. Available on dev for testing.',
            stats: ethnosStats,
            statusLabel: 'IN REVISION',
            statusColor: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
            dotColor: 'bg-amber-400',
            iconBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
            icon: PersonStanding,
          },
        ]
      : []),
    {
      slug: 'metro',
      title: 'METRO',
      displayTitle: 'Metro Topology',
      tagline: 'Spot cities by their subway maps',
      description: 'Stripped-down neon rapid transit diagrams from OpenStreetMap. 25-second countdown with high-voltage speed bonuses.',
      stats: metroStats,
      statusLabel: 'IN REVIEW',
      statusColor: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
      dotColor: 'bg-cyan-400',
      iconBg: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400',
      icon: TrainFront,
    },
    {
      slug: 'vantage',
      title: 'VANTAGE',
      displayTitle: 'Vantage',
      tagline: 'Tactical Earth Observation Telemetry',
      description: 'Macro-scale planetary detective work from Landsat satellite imagery. Calibrate aerospace telemetry and pinpoint geological wonders.',
      stats: null,
      statusLabel: 'COMING SOON',
      statusColor: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      dotColor: 'bg-emerald-400',
      iconBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
      icon: Satellite,
    },
  ];

  // Visible playable game totals
  const totalStreak = isDev
    ? (relicStats?.currentStreak || 0) +
      (metroStats?.currentStreak || 0) +
      (rootsStats?.currentStreak || 0) +
      (flagshipStats?.currentStreak || 0) +
      (orbitdropStats?.currentStreak || 0) +
      (ethnosStats?.currentStreak || 0) +
      (bearingsStats?.currentStreak || 0)
    : (relicStats?.currentStreak || 0) +
      (rootsStats?.currentStreak || 0) +
      (orbitdropStats?.currentStreak || 0) +
      (bearingsStats?.currentStreak || 0) +
      (flagshipStats?.currentStreak || 0);

  const totalPlayed = isDev
    ? (relicStats?.gamesPlayed || 0) +
      (metroStats?.gamesPlayed || 0) +
      (rootsStats?.gamesPlayed || 0) +
      (flagshipStats?.gamesPlayed || 0) +
      (orbitdropStats?.gamesPlayed || 0) +
      (ethnosStats?.gamesPlayed || 0) +
      (bearingsStats?.gamesPlayed || 0)
    : (relicStats?.gamesPlayed || 0) +
      (rootsStats?.gamesPlayed || 0) +
      (orbitdropStats?.gamesPlayed || 0) +
      (bearingsStats?.gamesPlayed || 0) +
      (flagshipStats?.gamesPlayed || 0);

  const completedTodayCount = liveProductionGames.filter((g) => g.stats?.todayCompleted).length;

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-[#07090e] text-slate-100 select-none">
      {/* Top System Header */}
      <header className="w-full max-w-md md:max-w-3xl mx-auto px-4 py-3 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/70 backdrop-blur sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-400 flex items-center justify-center font-black text-slate-950 text-sm shadow-md shadow-emerald-500/30">
            <GamepadDirectional size={20} />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-black tracking-tight text-white uppercase font-sans">
                Minty<span className="text-rose-500">.red</span>
              </span>
              {isDev && (
                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold uppercase tracking-wider">
                  Dev Site
                </span>
              )}
            </div>
            <div className="text-[9px] font-mono text-emerald-400/90 font-semibold uppercase tracking-wider">
              5-Minute Daily Brain Arcade
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {totalStreak > 0 && (
            <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold font-mono">
              <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{totalStreak}d</span>
            </div>
          )}

          <button
            onClick={handleToggleSound}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </header>

      {/* Main Arcade Feed */}
      <main className="flex-1 w-full max-w-md md:max-w-3xl mx-auto px-4 py-5 flex flex-col justify-between">
        
        {/* Full Cyberpunk Hero Pitch */}
        <section className="mb-4 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono font-bold">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            <span>NO DOWNLOADS // INSTANT PLAY</span>
          </div>

          <h1 className="text-2xl font-black text-white tracking-tight uppercase leading-none font-sans">
            BITE-SIZED GAMES <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400">
              FULL-SIZED FUN
            </span>
          </h1>

          <p className="text-xs text-slate-400 leading-relaxed font-sans pt-0.5">
            {HUB_METADATA.description}
          </p>
        </section>

        {/* Arcade Pass Banner (for free users) */}
        {/* {!isPassHolder && (
          <div
            onClick={() => openPassModal('plans', 'Lock in $9.99/yr')}
            className="cursor-pointer mb-4 p-3 rounded-2xl bg-gradient-to-r from-amber-950/40 via-orange-950/30 to-slate-900 border border-amber-500/30 hover:border-amber-400/50 shadow-lg flex items-center justify-between gap-3 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <div className="text-xs font-black text-white flex items-center gap-1.5">
                  <span>Minty Arcade Pass</span>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-bold uppercase">
                    New
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 font-medium">
                  100% Ad-Free • Infinite Play • Daily Archives
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0">
              <span className="text-xs font-black text-amber-400 font-mono">$9.99/yr</span>
              <span className="text-[8px] text-slate-400 uppercase tracking-wider">$0.19/week</span>
            </div>
          </div>
        )} */}

        {/* DAILY SWEEP CHECKLIST */}
        <section className="mb-4 rounded-2xl p-3 bg-slate-950/90 border border-slate-800/90 shadow-md">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                Daily Sweep
              </span>
              <span className="text-xs font-black font-mono text-white">
                {completedTodayCount} / {liveProductionGames.length}
              </span>
              {completedTodayCount === liveProductionGames.length && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold uppercase">
                  All Clear
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400">
              <Clock className="w-3 h-3 text-slate-500" />
              <span>Resets in {utcCountdown} UTC</span>
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden mb-2.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400 transition-all duration-500"
              style={{ width: `${(completedTodayCount / liveProductionGames.length) * 100}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {liveProductionGames.map((g) => {
              const done = Boolean(g.stats?.todayCompleted);
              return (
                <a
                  key={g.slug}
                  href={`/${g.slug}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      soundEngine.playTap();
                      onSelectGame(g.slug);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all ${
                    done
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-cyan-500/50 hover:text-white'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-600 shrink-0" />
                  )}
                  <span>{g.displayTitle}</span>
                </a>
              );
            })}
          </div>
        </section>

        {/* LIVE PRODUCTION CABINETS */}
        <section className="mb-4">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2 px-0.5">
            <span className="text-cyan-400 font-bold tracking-wider">// NOW AVAILABLE</span>
            {/* <span className="text-slate-500 font-semibold">- - - - - -</span> */}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {liveProductionGames.map((g) => {
            const Icon = g.icon;
            const doneToday = Boolean(g.stats?.todayCompleted);
            return (
              <a
                key={g.slug}
                href={`/${g.slug}`}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    soundEngine.playTap();
                    onSelectGame(g.slug);
                  }
                }}
                className="flex flex-col justify-between group cursor-pointer rounded-2xl p-3 bg-slate-950 border border-slate-800/90 hover:border-cyan-500/50 shadow-md shadow-cyan-500/5 active:scale-[0.99] transition-all relative overflow-hidden select-none outline-none focus:ring-2 focus:ring-cyan-400/40"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400 group-hover:text-cyan-300 transition-colors">
                        <Icon className="w-4.5 h-4.5 stroke-[2.2]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 font-mono">
                          <h2 className="text-sm font-black text-white tracking-tight uppercase group-hover:text-cyan-300 transition-colors">
                            {g.title}
                          </h2>
                          {doneToday ? (
                            <span className="text-[8px] font-mono px-1.5 py-0.2 rounded border font-bold uppercase bg-emerald-500/15 text-emerald-300 border-emerald-500/35 flex items-center gap-0.5">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Done
                            </span>
                          ) : (
                            <span className={`text-[8px] font-mono px-1.5 py-0.2 rounded border font-bold uppercase ${g.badgeColor}`}>
                              {g.badge}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-sans">{g.tagline}</div>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-black text-[11px] uppercase group-hover:bg-cyan-300 group-hover:scale-105 transition-all shadow-md shadow-cyan-400/20 flex items-center gap-1 font-mono shrink-0">
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{doneToday ? 'VIEW' : 'PLAY'}</span>
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400 font-sans leading-relaxed">
                    {g.description}
                  </p>
                </div>

                <div className="mt-2 pt-1.5 border-t border-slate-900 flex items-center justify-between text-[9px] font-mono text-slate-500">
                  <span>HIGH SCORE: <strong className="text-slate-300">{g.stats?.highScore || 0} PTS</strong></span>
                  <span>STREAK: <strong className="text-amber-400">🔥 {g.stats?.currentStreak || 0}d</strong></span>
                </div>
              </a>
            );
          })}
          </div>
        </section>

        {/* COMING SOON CABINETS: Dev-only preview of in-progress games */}
        {isDev && (
          <section className="mb-4">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2 px-0.5">
              <span className="text-amber-400 font-bold tracking-wider">// COMING SOON</span>
              <span className="text-slate-500 font-semibold font-mono">IN DEVELOPMENT</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {comingSoonGames.map((g) => {
                const Icon = g.icon;
                return (
                  <div
                    key={g.slug}
                    className="group rounded-2xl p-3 bg-slate-950/80 border border-slate-800/80 hover:border-slate-700/80 shadow-md transition-all relative overflow-hidden select-none"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${g.iconBg}`}>
                          <Icon className="w-4.5 h-4.5 stroke-[2.2]" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-mono">
                            <h3 className="text-sm font-black text-white tracking-tight uppercase truncate">
                              {g.title}
                            </h3>
                          </div>
                          <div className="text-[10px] text-slate-400 font-sans truncate">{g.tagline}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-[9px] font-mono px-2 py-0.5 rounded border font-bold flex items-center gap-1.5 uppercase ${g.statusColor}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${g.dotColor} animate-pulse`} />
                          {g.statusLabel}
                        </span>

                        <button
                          onClick={() => {
                            soundEngine.playTap();
                            onSelectGame(g.slug);
                          }}
                          className="text-[9px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold hover:bg-amber-400 hover:text-slate-950 transition-colors"
                          title="Test Prototype (Dev)"
                        >
                          TEST ⚡
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 pt-1.5 border-t border-slate-900 text-[10px] text-slate-500 font-sans leading-relaxed">
                      {g.description}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Editorial Overview, How It Works & Strategy Guides */}
        <section className="mb-4 rounded-2xl p-4 bg-slate-950/75 border border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
              // ABOUT THE DAILY ARCADE &amp; HOW TO PLAY
            </h2>
            <a
              href="/guides.html"
              className="text-[11px] font-sans font-semibold text-sky-400 hover:text-sky-300 transition-colors shrink-0"
            >
              Full Guides →
            </a>
          </div>

          <p className="text-xs text-slate-300 font-sans leading-relaxed">
            {HUB_METADATA.overview}
          </p>

          <ol className="space-y-1.5 text-[11px] text-slate-400 font-sans leading-relaxed list-decimal list-inside">
            {HUB_METADATA.instructions.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>

          <div className="pt-2 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] font-sans text-slate-400">
            <div>
              <strong className="text-slate-200">Geography &amp; Geodesy:</strong>{' '}
              <a href="/guides.html#bearings" className="text-sky-400 hover:underline">BEARINGS°</a> tests true great-circle compass headings, while{' '}
              <a href="/guides.html#flagship" className="text-sky-400 hover:underline">Flagship</a> decodes 164 sovereign flags by optical color ratios.
            </div>
            <div>
              <strong className="text-slate-200">History, Etymology &amp; Physics:</strong>{' '}
              <a href="/guides.html#relic" className="text-sky-400 hover:underline">RELIC</a> explores 5,000 years of museum artifacts,{' '}
              <a href="/guides.html#roots" className="text-sky-400 hover:underline">Roots</a> traces global surnames, and{' '}
              <a href="/guides.html#orbitdrop" className="text-sky-400 hover:underline">OrbitDrop</a> simulates 2D Keplerian gravity slingshots.
            </div>
          </div>
        </section>

        {/* Global Footer Stats & Policy Links */}
        <footer className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              onClick={() => openPassModal(isPassHolder ? 'member' : 'plans')}
              className="text-[11px] text-amber-400 hover:text-amber-500 font-sans flex items-center gap-1 transition-colors"
              title={isPassHolder ? 'Arcade Pass Settings' : 'Arcade Pass'}
            >
              {isPassHolder ? (
                <>
                  <Crown className="w-3 h-3 text-amber-400/80" />
                  <span>Arcade Pass</span>
                </>
              ) : (
                <>
                  <Trophy className="w-3 h-3 text-amber-400/70" />
                  <span>Arcade Pass</span>
                </>
              )}
            </button>
            <span className="text-slate-700">·</span>
            <a
              href="/guides.html"
              className="text-[11px] text-slate-400 hover:text-slate-200 font-sans transition-colors"
            >
              Guides
            </a>
            <a
              href="/about.html"
              className="text-[11px] text-slate-400 hover:text-slate-200 font-sans transition-colors"
            >
              About
            </a>
            <a
              href="/contact.html"
              className="text-[11px] text-slate-400 hover:text-slate-200 font-sans transition-colors"
            >
              Contact
            </a>
            <a
              href="/privacy.html"
              className="text-[11px] text-slate-500 hover:text-slate-300 font-sans transition-colors"
            >
              Privacy
            </a>
            <a
              href="/terms.html"
              className="text-[11px] text-slate-500 hover:text-slate-300 font-sans transition-colors"
            >
              Terms
            </a>
          </div>

          <span className="flex items-center gap-1 text-slate-400 font-medium">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {totalPlayed} Played
          </span>
        </footer>

      </main>
    </div>
  );
}
