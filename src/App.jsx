import React, { useState, useEffect, lazy, Suspense } from 'react';
import { ArcadeHub } from './hub/ArcadeHub';
import { StudioDashboard } from './dashboard/StudioDashboard';
import { RootsGame } from './games/roots/RootsGame';
import { FlagshipGame, FlagHexGame } from './games/flagship/FlagshipGame';
import { OrbitDropGame } from './games/orbitdrop/OrbitDropGame';
import { MetroGame } from './games/metro/MetroGame';
import { RelicGame } from './games/relic/RelicGame';
import { ReviewDrawer } from './shared/components/ReviewDrawer';

const BearingsGame = lazy(() =>
  import('./games/bearings/BearingsGame').then((m) => ({ default: m.BearingsGame }))
);

const EthnosGame = lazy(() =>
  import('./games/ethnos/EthnosGame').then((m) => ({ default: m.EthnosGame }))
);
import { ArcadePassProvider } from './shared/context/ArcadePassContext';
import { ArcadePassModal } from './shared/components/ArcadePassModal';
import { ALL_GAMES, getAvailableGames, isDevSite, isReviewAllowedEnvironment, normalizeGameSlug } from './shared/utils/environment';
import { getRouteMetadata } from './shared/data/gameMetadata';
import { initAnalytics, trackPageView, trackGameView } from './shared/analytics/analyticsService';

function resolveRoute() {
  const host = window.location.hostname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const rawPathname = window.location.pathname.toLowerCase().replace(/^\/+|\/+$/g, '');
  const pathname = normalizeGameSlug(rawPathname);
  const isDev = isDevSite();
  const availableGames = getAvailableGames();

  // 1. Redirect legacy ?game= query param to /[game]
  const gameParam = params.get('game')?.toLowerCase();
  if (gameParam) {
    let target = normalizeGameSlug(gameParam);
    if (!ALL_GAMES.includes(target) && target !== 'dash' && target !== 'hub') {
      target = 'orbitdrop';
    } else if (!isDev && ALL_GAMES.includes(target) && !availableGames.includes(target)) {
      // Hidden on production site; fallback to orbitdrop
      target = 'orbitdrop';
    }

    const cleanParams = new URLSearchParams(window.location.search);
    cleanParams.delete('game');
    const qs = cleanParams.toString();
    const newPath = target === 'hub' ? '/' : `/${target}`;
    const newUrl = `${newPath}${qs ? '?' + qs : ''}${window.location.hash}`;
    window.history.replaceState({}, '', newUrl);
    return target;
  }

  // 2. Studio Dashboard (dash.minty.red, /dash, ?dash=true, ?view=studio)
  if (
    host.startsWith('dash.') ||
    host === 'dash.minty.red' ||
    host === 'dash.bobby.blue' ||
    pathname === 'dash' ||
    params.get('dash') === 'true' ||
    params.get('view') === 'studio'
  ) {
    return 'dash';
  }

  // 3. Direct standalone subdomains
  for (const slug of ALL_GAMES) {
    if (host.startsWith(`${slug}.`)) {
      if (availableGames.includes(slug)) return slug;
      return 'orbitdrop';
    }
  }

  // 4. Clean path routing (minty.red/[game])
  if (pathname) {
    if (pathname === 'vantage' && !availableGames.includes('vantage')) {
      return 'coming_soon:vantage';
    }
    if (ALL_GAMES.includes(pathname)) {
      if (availableGames.includes(pathname)) {
        return pathname;
      }
      if (pathname === 'metro') {
        return 'coming_soon:metro';
      }
      // If in dev lab but viewed on production, redirect to /orbitdrop
      const cleanParams = new URLSearchParams(window.location.search);
      const qs = cleanParams.toString();
      window.history.replaceState({}, '', `/orbitdrop${qs ? '?' + qs : ''}${window.location.hash}`);
      return 'orbitdrop';
    }

    // Stopped game or unrecognized route: redirect to home hub
    if (pathname !== 'hub') {
      const cleanParams = new URLSearchParams(window.location.search);
      const qs = cleanParams.toString();
      window.history.replaceState({}, '', `/${qs ? '?' + qs : ''}${window.location.hash}`);
      return 'hub';
    }
  }

  // 5. Default to public Arcade Hub
  return 'hub';
}

export function App() {
  const [activeGame, setActiveGame] = useState(() => resolveRoute());

  const [challengeCode, setChallengeCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('c');
  });

  // Track if game was launched with director review enabled (never on production)
  const [isReviewMode, setIsReviewMode] = useState(() => {
    if (!isReviewAllowedEnvironment()) return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('review') === 'true';
  });

  const handleSelectGame = (gameSlug, enableReview = false) => {
    let target = normalizeGameSlug(gameSlug);
    const available = getAvailableGames();

    if (target !== 'hub' && target !== 'dash' && !available.includes(target)) {
      target = 'orbitdrop';
    }

    const allowReview = Boolean(enableReview) && isReviewAllowedEnvironment();
    setActiveGame(target);
    setIsReviewMode(allowReview);

    const url = new URL(window.location);
    url.searchParams.delete('game');
    url.searchParams.delete('dash');

    if (allowReview) {
      url.searchParams.set('review', 'true');
    } else {
      url.searchParams.delete('review');
    }

    if (target === 'hub') {
      url.pathname = '/';
      url.searchParams.delete('c');
    } else if (target === 'dash') {
      url.pathname = '/dash';
      url.searchParams.delete('c');
    } else {
      url.pathname = `/${target}`;
    }
    window.history.pushState({}, '', url);
  };

  const handleHome = () => {
    // If was in review mode, go back to dash; else go back to public hub
    if (isReviewMode) {
      handleSelectGame('dash');
    } else {
      handleSelectGame('hub');
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const nextGame = resolveRoute();
      setActiveGame(nextGame);
      const params = new URLSearchParams(window.location.search);
      setChallengeCode(params.get('c'));
      setIsReviewMode(isReviewAllowedEnvironment() && params.get('review') === 'true');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    initAnalytics();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }

    const meta = getRouteMetadata(activeGame);
    const path = activeGame === 'hub' ? '/' : `/${activeGame}`;
    const title = activeGame === 'dash' ? 'Minty.red | Studio' : meta.title;

    if (typeof document !== 'undefined') {
      document.title = activeGame === 'hub' || activeGame === 'dash' ? title : `${meta.title} | Minty.red`;
      const descEl = document.querySelector('meta[name="description"]');
      if (descEl && meta.description) {
        descEl.setAttribute('content', meta.description);
      }
    }

    trackPageView(path, title);
    if (activeGame !== 'hub' && activeGame !== 'dash') {
      trackGameView(activeGame, 'navigation');
    }
  }, [activeGame]);

  const getGameTitle = (slug) => {
    const normalized = normalizeGameSlug(slug);
    if (normalized === 'roots') return 'Roots: Surname Origins';
    if (normalized === 'ethnos') return 'Ethnos: Micro Ethnoguesser';
    if (normalized === 'flagship') return 'Flagship: Flag Identification';
    if (normalized === 'orbitdrop') return 'OrbitDrop: Micro-Gravity Slingshot';
    if (normalized === 'bearings' || normalized === 'bearinglock') return 'BEARINGS°: Global Navigation';
    if (normalized === 'metro') return 'METRO: Transit Topology Reflex';
    if (normalized === 'relic') return 'RELIC: Daily Archaeology Puzzle';
    return slug;
  };

  return (
    <ArcadePassProvider>
      <div className="w-full min-h-[100dvh] bg-[#07090e] font-sans antialiased text-slate-100 flex justify-center relative">
        {/* 1. Studio Review Dashboard (dash.minty.red) */}
      {activeGame === 'dash' && (
        <StudioDashboard
          onLaunchGame={(slug, reviewMode) => handleSelectGame(slug, reviewMode)}
          onSwitchToArcade={() => handleSelectGame('hub')}
        />
      )}

      {/* 2. Public Arcade Hub (minty.red) */}
      {activeGame === 'hub' && (
        <ArcadeHub
          onSelectGame={(slug) => handleSelectGame(slug, false)}
          onOpenDashboard={() => handleSelectGame('dash')}
        />
      )}

      {/* 3. Production Game: OrbitDrop */}
      {activeGame === 'orbitdrop' && (
        <OrbitDropGame
          onHome={handleHome}
          onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
          challengeCode={challengeCode}
        />
      )}

      {/* 4. Dev Lab Game: Ethnos (lazy-loaded to keep Leaflet & polygon data out of prod bundle) */}
      {activeGame === 'ethnos' && (
        <Suspense fallback={<div className="w-full min-h-[100dvh] bg-slate-950" />}>
          <EthnosGame
            onHome={handleHome}
            onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
            challengeCode={challengeCode}
          />
        </Suspense>
      )}

      {/* 5. Production Game: Bearings (lazy-loaded to keep d3-geo & world land data out of initial bundle) */}
      {(activeGame === 'bearings' || activeGame === 'bearinglock' || activeGame === 'bearing_lock') && (
        <Suspense
          fallback={
            <div className="w-full min-h-[100dvh] bg-[#0b0c0e] flex flex-col items-center justify-center gap-3 text-slate-300">
              <div className="w-14 h-14 rounded-2xl bg-[#14151a] border border-orange-500/40 flex items-center justify-center shadow-lg shadow-orange-950/30 animate-pulse">
                <div className="w-6 h-6 rounded-full border-2 border-[#ff5722] border-t-transparent animate-spin" />
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-orange-400">
                Calibrating Compass...
              </div>
            </div>
          }
        >
          <BearingsGame
            onHome={handleHome}
            onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
            challengeCode={challengeCode}
          />
        </Suspense>
      )}

      {/* 6. Production Game: RELIC */}
      {activeGame === 'relic' && (
        <RelicGame
          onHome={handleHome}
          onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
          challengeCode={challengeCode}
        />
      )}

      {/* 7. Dev Lab Game: METRO */}
      {activeGame === 'metro' && (
        <MetroGame
          onHome={handleHome}
          onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
          challengeCode={challengeCode}
        />
      )}

      {/* 8. Dev Lab Game: Roots */}
      {activeGame === 'roots' && (
        <RootsGame
          onHome={handleHome}
          onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
          challengeCode={challengeCode}
        />
      )}

      {/* 9. Production Game: Flagship */}
      {(activeGame === 'flagship' || activeGame === 'flaghex') && (
        <FlagshipGame
          onHome={handleHome}
          onSelectGame={(slug) => handleSelectGame(slug, isReviewMode)}
          challengeCode={challengeCode}
        />
      )}

      {/* 10. Coming Soon Routes (e.g. /metro, /vantage on production) */}
      {typeof activeGame === 'string' && activeGame.startsWith('coming_soon:') && (() => {
        const comingSlug = activeGame.replace('coming_soon:', '');
        const isMetro = comingSlug === 'metro';
        const title = isMetro ? 'METRO: Transit Topology' : 'VANTAGE';
        const subtitle = isMetro
          ? 'Spot cities by their stripped-down neon subway maps.'
          : 'Tactical Earth Observation Telemetry from Landsat imagery.';
        return (
          <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-[#07090e] text-slate-100 p-6 text-center">
            <div className="w-full max-w-sm rounded-2xl bg-slate-950 border border-slate-800 p-6 space-y-4 shadow-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider">
                Coming Soon
              </div>
              <h1 className="text-xl font-black text-white tracking-tight uppercase">{title}</h1>
              <p className="text-xs text-slate-400 leading-relaxed">{subtitle}</p>
              <button
                onClick={() => handleSelectGame('hub')}
                className="w-full py-3 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs uppercase tracking-wider transition-all active:scale-[0.98]"
              >
                Back to Minty.red Arcade
              </button>
            </div>
          </div>
        );
      })()}

      {/* Universal In-Game Review Drawer (Active only in dev/studio review mode, never on production) */}
      {['roots', 'ethnos', 'flagship', 'flaghex', 'orbitdrop', 'bearings', 'bearinglock', 'metro', 'relic'].includes(activeGame) && isReviewAllowedEnvironment() && isReviewMode && (
        <ReviewDrawer
          gameSlug={activeGame}
          gameTitle={getGameTitle(activeGame)}
          onReviewSubmitted={() => {
            // Can choose to return to dashboard after review
          }}
        />
      )}

      {/* Minty Arcade Pass Modal */}
      <ArcadePassModal />
    </div>
  </ArcadePassProvider>
  );
}

export default App;
