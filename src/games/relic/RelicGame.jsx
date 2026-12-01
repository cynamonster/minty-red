import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ROUNDS_PER_GAME,
  MAX_AXIS_SCORE,
  MAX_GAME_SCORE,
  loadRelicArtifacts,
  getCachedRelicArtifacts,
  resolveRelicImageUrl,
  preloadDeckImages,
  getDailyDeck,
  getBlitzDeck,
  calculateRelicScore,
  formatYear,
  dateKeyToDayIndex,
  dayIndexToDateKey,
  getRelicPuzzleNumber,
} from './datasets/artifacts';
import { RelicLeafletMap } from './components/RelicLeafletMap';
import { VaneVaultHero } from './components/VaneVaultHero';
import { TimelineScrubber } from './components/TimelineScrubber';
import {
  VaultCodexModal,
  getRelicCodex,
  recordCodexDiscovery,
} from './components/VaultCodexModal';
import { calculateDistanceKm } from '../../shared/components/VectorMap';
import { GameContainer } from '../../shared/components/GameContainer';
import { NextGameDrawer } from '../../shared/components/NextGameDrawer';
import { AdBanner } from '../../shared/components/AdBanner';
import { GameArchivePicker } from '../../shared/components/GameArchivePicker';
import { useArcadePass } from '../../shared/context/ArcadePassContext';
import { soundEngine } from '../../shared/audio/soundEngine';
import {
  getTodayKey,
  saveGameScore,
  getGameStats,
  canPlayInfiniteMode,
  incrementDailyInfinitePlays,
  grantRewardedInfinitePlay,
  saveArchiveScore,
} from '../../shared/storage/playerStorage';
import {
  isH5AdsEnabled,
  showRewardedAd,
  showInterstitialAd,
  evaluateWarpCheckpointEligibility,
} from '../../shared/ads/h5AdsService';
import {
  trackGameStart,
  trackMonetizationEvent,
} from '../../shared/analytics/analyticsService';
import { isDevSite } from '../../shared/utils/environment';
import { shareResult, copyShareText } from '../../shared/share/shareService';
import { encodeChallenge, decodeChallenge } from '../../shared/challenge/challengeCodec';
import {
  Clock,
  Sparkles,
  Zap,
  Maximize2,
  X,
  RotateCcw,
  Share2,
  Swords,
  Calendar,
  ChevronRight,
  Play,
  Crown,
  CheckCircle2,
  Ruler,
  Layers,
  Tag,
  History,
  BookOpen,
} from 'lucide-react';

const BLITZ_ROUND_SECONDS = 45;

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTimeUntilNextUtcMidnight() {
  const now = new Date();
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getDailyRecordStorageKey(dateKey) {
  return `relic_daily_record_${dateKey}`;
}

function loadSavedDailyRecord(dateKey) {
  try {
    const raw = localStorage.getItem(getDailyRecordStorageKey(dateKey));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function persistDailyRecord(dateKey, record) {
  try {
    localStorage.setItem(getDailyRecordStorageKey(dateKey), JSON.stringify(record));
  } catch {}
}

export function RelicGame({ onHome, onSelectGame, challengeCode, isStandalone = false }) {
  const { isPassHolder, openPassModal } = useArcadePass();
  const isDev = isDevSite();
  const isUnlimited = isPassHolder || isDev || isStandalone;

  const todayKey = getTodayKey();
  const todayPuzzleNum = getRelicPuzzleNumber(todayKey);

  const [mode, setMode] = useState('menu'); // 'menu' | 'daily' | 'archive' | 'blitz' | 'challenge' | 'game_over'
  const [artifactsPool, setArtifactsPool] = useState(() => getCachedRelicArtifacts());
  const [codex, setCodex] = useState(() => getRelicCodex());
  const [stats, setStats] = useState(() => getGameStats('relic'));
  const [challengeData, setChallengeData] = useState(null);

  // Active run metadata (ensures exact challenge parity & debrief persistence)
  const [runMeta, setRunMeta] = useState({
    originMode: 'daily', // 'daily' | 'archive' | 'blitz'
    dateKey: todayKey,
    puzzleNum: todayPuzzleNum,
    seed: dateKeyToDayIndex(todayKey),
    isTimed: false,
  });

  // Deck & active round state
  const [deck, setDeck] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [history, setHistory] = useState([]); // array of round outcomes

  // User input state
  const [userPin, setUserPin] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null); // integer year or null

  // Round flow & timer state
  const [isLocked, setIsLocked] = useState(false);
  const [roundResult, setRoundResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(BLITZ_ROUND_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);

  // Modals & UI feedback
  const [showArchivePicker, setShowArchivePicker] = useState(false);
  const [showCodexModal, setShowCodexModal] = useState(false);
  const [showBlitzGateModal, setShowBlitzGateModal] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(null);
  const [nextDailyCountdown, setNextDailyCountdown] = useState(() =>
    getTimeUntilNextUtcMidnight()
  );

  // Mutable refs to prevent stale closures in timers & schedulers
  const artifactsPoolRef = useRef(artifactsPool);
  artifactsPoolRef.current = artifactsPool;

  // Lazy-load 365-artifact JSON dataset on mount
  useEffect(() => {
    let mounted = true;
    if (artifactsPoolRef.current.length === 0) {
      loadRelicArtifacts().then((list) => {
        if (mounted) {
          artifactsPoolRef.current = list;
          setArtifactsPool(list);
        }
      });
    }
    return () => {
      mounted = false;
    };
  }, []);
  const timerRef = useRef(null);
  const gameStartTimeRef = useRef(0);
  const totalElapsedSecRef = useRef(0);
  const userPinRef = useRef(null);
  const selectedYearRef = useRef(null);
  const activeRelicRef = useRef(null);
  const isLockedRef = useRef(false);
  const isFirstSessionRef = useRef((stats?.gamesPlayed || 0) === 0);
  const blitzRunsCompletedRef = useRef(0);
  const interstitialSchedulerRef = useRef({
    runStartAt: 0,
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });

  const activeRelic = deck[currentIndex] || null;
  activeRelicRef.current = activeRelic;
  userPinRef.current = userPin;
  selectedYearRef.current = selectedYear;
  isLockedRef.current = isLocked;

  const isPlaying = ['daily', 'archive', 'blitz', 'challenge'].includes(mode);
  const savedTodayRecord = loadSavedDailyRecord(todayKey);
  const isDailyLockedToday = Boolean(stats.todayCompleted && savedTodayRecord && !isDev && !isStandalone);

  // Keep UTC next-daily countdown ticking on menu and game_over screens
  useEffect(() => {
    if (mode !== 'menu' && mode !== 'game_over') return;
    const id = setInterval(() => {
      setNextDailyCountdown(getTimeUntilNextUtcMidnight());
    }, 1000);
    return () => clearInterval(id);
  }, [mode]);

  // Reset per-round inputs (never auto-opens inspect modal)
  const resetRoundInputs = useCallback(() => {
    setUserPin(null);
    userPinRef.current = null;
    setSelectedYear(null);
    selectedYearRef.current = null;
    setIsLocked(false);
    isLockedRef.current = false;
    setRoundResult(null);
    setTimeLeft(BLITZ_ROUND_SECONDS);
    setInspectModalOpen(false);
  }, []);

  // Auto-resolve round if Blitz countdown timer hits 0 (reads live refs, never stale)
  const handleTimeExpired = useCallback(() => {
    const relic = activeRelicRef.current;
    if (!relic || isLockedRef.current) return;

    soundEngine.playParadoxFizzle();
    setInspectModalOpen(false);

    const livePin = userPinRef.current;
    const liveYear = selectedYearRef.current;

    const distanceKm = livePin
      ? calculateDistanceKm(
          livePin.lat,
          livePin.lng,
          relic.coordinates.lat,
          relic.coordinates.lng
        )
      : null;

    const outcome = calculateRelicScore({
      guessedYear: liveYear,
      exactYear: relic.exactYear,
      distanceKm,
    });

    // Halve score as timeout penalty while still crediting entered pin/year
    outcome.chronoScore = Math.floor(outcome.chronoScore * 0.5);
    outcome.geoScore = Math.floor(outcome.geoScore * 0.5);
    outcome.resonanceBonusPts = Math.floor(outcome.resonanceBonusPts * 0.5);
    outcome.totalRoundScore = outcome.chronoScore + outcome.geoScore + outcome.resonanceBonusPts;
    outcome.timeExpired = true;

    const { codex: nextCodex, isNewDiscovery } = recordCodexDiscovery(relic, outcome);
    outcome.isNewDiscovery = isNewDiscovery;
    setCodex(nextCodex);

    setRoundResult(outcome);
    setIsLocked(true);
    isLockedRef.current = true;
    setTotalScore((prev) => prev + outcome.totalRoundScore);
  }, []);

  // Launch Challenge Mode (exact 5-artifact parity for both Daily and Blitz challenges)
  const startChallenge = useCallback(
    async (decoded) => {
      soundEngine.playTap();
      const pool = artifactsPoolRef.current.length > 0
        ? artifactsPoolRef.current
        : await loadRelicArtifacts();
      if (artifactsPoolRef.current.length === 0) {
        artifactsPoolRef.current = pool;
        setArtifactsPool(pool);
      }

      const isDailyChallenge =
        decoded.mode === 'daily' ||
        (!decoded.mode && typeof decoded.seed === 'number' && decoded.seed > 15000 && decoded.seed < 100000);

      const resolvedDeck = isDailyChallenge
        ? getDailyDeck(pool, decoded.seed)
        : getBlitzDeck(pool, decoded.seed);
      preloadDeckImages(resolvedDeck);

      const dateKey = isDailyChallenge ? dayIndexToDateKey(decoded.seed) : null;
      const puzzleNum = isDailyChallenge ? getRelicPuzzleNumber(decoded.seed) : null;

      setRunMeta({
        originMode: isDailyChallenge ? 'daily' : 'blitz',
        dateKey,
        puzzleNum,
        seed: decoded.seed,
        isTimed: !isDailyChallenge,
      });
      setDeck(resolvedDeck);
      setCurrentIndex(0);
      setTotalScore(0);
      setHistory([]);
      setElapsedSec(0);
      resetRoundInputs();
      setMode('challenge');
      gameStartTimeRef.current = Date.now();
      try {
        trackGameStart('relic', isDailyChallenge ? 'challenge_daily' : 'challenge_blitz');
      } catch {}
    },
    [resetRoundInputs]
  );

  // Process incoming ?c= challenge code on mount
  useEffect(() => {
    if (challengeCode) {
      const decoded = decodeChallenge(challengeCode);
      if (decoded && decoded.gameSlug === 'relic') {
        setChallengeData(decoded);
        startChallenge(decoded);
      }
    }
  }, [challengeCode, startChallenge]);

  // Active gameplay clock:
  // - Timed (Blitz / Blitz Challenge): 45s countdown with warning ticks under 15s
  // - Untimed (Daily / Archive / Daily Challenge): calm elapsed clock
  useEffect(() => {
    if (!isPlaying || isLocked || !activeRelic) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - gameStartTimeRef.current) / 1000));

      if (runMeta.isTimed) {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            handleTimeExpired();
            return 0;
          }
          const next = prev - 1;
          if (next <= 15) {
            const urgency = Math.max(1, 16 - next);
            soundEngine.playQuantumDecayTick(urgency);
          }
          return next;
        });
      }
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, currentIndex, isLocked, activeRelic, runMeta.isTimed, handleTimeExpired]);

  // Open persisted Daily debrief when already completed today
  const openCompletedDailyDebrief = () => {
    if (!savedTodayRecord) return;
    soundEngine.playTap();
    setChallengeData(null);
    setRunMeta({
      originMode: 'daily',
      dateKey: savedTodayRecord.dateKey || todayKey,
      puzzleNum: savedTodayRecord.puzzleNum || todayPuzzleNum,
      seed: dateKeyToDayIndex(savedTodayRecord.dateKey || todayKey),
      isTimed: false,
    });
    setTotalScore(savedTodayRecord.totalScore || 0);
    totalElapsedSecRef.current = savedTodayRecord.elapsedSec || 0;
    setHistory(savedTodayRecord.history || []);
    setShowConfetti(false);
    setMode('game_over');
  };

  // Start Daily Mode (Untimed)
  const startDaily = async () => {
    if (isDailyLockedToday) {
      openCompletedDailyDebrief();
      return;
    }
    soundEngine.playTap();
    setChallengeData(null);
    const pool = artifactsPoolRef.current.length > 0
      ? artifactsPoolRef.current
      : await loadRelicArtifacts();
    if (artifactsPoolRef.current.length === 0) {
      artifactsPoolRef.current = pool;
      setArtifactsPool(pool);
    }
    const dayIdx = dateKeyToDayIndex(todayKey);
    const dailyDeck = getDailyDeck(pool, dayIdx);
    preloadDeckImages(dailyDeck);
    setRunMeta({
      originMode: 'daily',
      dateKey: todayKey,
      puzzleNum: getRelicPuzzleNumber(dayIdx),
      seed: dayIdx,
      isTimed: false,
    });
    setDeck(dailyDeck);
    setCurrentIndex(0);
    setTotalScore(0);
    setHistory([]);
    setElapsedSec(0);
    resetRoundInputs();
    setMode('daily');
    gameStartTimeRef.current = Date.now();
    try {
      trackGameStart('relic', 'daily');
    } catch {}
  };

  // Start Archive Date (Untimed)
  const startArchiveDate = async (dateKey) => {
    if (dateKey === todayKey) {
      startDaily();
      return;
    }
    soundEngine.playTap();
    setChallengeData(null);
    const pool = artifactsPoolRef.current.length > 0
      ? artifactsPoolRef.current
      : await loadRelicArtifacts();
    if (artifactsPoolRef.current.length === 0) {
      artifactsPoolRef.current = pool;
      setArtifactsPool(pool);
    }
    const dayIdx = dateKeyToDayIndex(dateKey);
    const archiveDeck = getDailyDeck(pool, dayIdx);
    preloadDeckImages(archiveDeck);
    setRunMeta({
      originMode: 'archive',
      dateKey,
      puzzleNum: getRelicPuzzleNumber(dayIdx),
      seed: dayIdx,
      isTimed: false,
    });
    setDeck(archiveDeck);
    setCurrentIndex(0);
    setTotalScore(0);
    setHistory([]);
    setElapsedSec(0);
    resetRoundInputs();
    setMode('archive');
    gameStartTimeRef.current = Date.now();
    try {
      trackGameStart('relic', 'archive');
    } catch {}
  };

  // Launch Blitz Session core (45s countdown, deterministic seed for challenge sharing)
  const beginBlitzSession = useCallback(async () => {
    setChallengeData(null);
    const pool = artifactsPoolRef.current.length > 0
      ? artifactsPoolRef.current
      : await loadRelicArtifacts();
    if (artifactsPoolRef.current.length === 0) {
      artifactsPoolRef.current = pool;
      setArtifactsPool(pool);
    }
    const blitzSeed = Math.floor(Math.random() * 900000000) + 100000;
    const blitzDeck = getBlitzDeck(pool, blitzSeed);
    preloadDeckImages(blitzDeck);
    if (!interstitialSchedulerRef.current.runStartAt) {
      interstitialSchedulerRef.current.runStartAt = Date.now();
    }
    setRunMeta({
      originMode: 'blitz',
      dateKey: null,
      puzzleNum: null,
      seed: blitzSeed,
      isTimed: true,
    });
    setDeck(blitzDeck);
    setCurrentIndex(0);
    setTotalScore(0);
    setHistory([]);
    setElapsedSec(0);
    resetRoundInputs();
    setMode('blitz');
    gameStartTimeRef.current = Date.now();
    try {
      trackGameStart('relic', 'blitz');
    } catch {}
  }, [resetRoundInputs]);

  // Launch Blitz with OrbitDrop-parity daily cap, Rewarded Ad gate, & Hook-Then-Cadence Interstitial
  const handleLaunchBlitz = useCallback(() => {
    soundEngine.playTap();

    const startWithOptionalInterstitial = () => {
      const h5Active = isH5AdsEnabled({ isPassHolder, isStandalone });
      if (blitzRunsCompletedRef.current > 0) {
        const evaluation = evaluateWarpCheckpointEligibility(
          interstitialSchedulerRef.current,
          {
            now: Date.now(),
            mode: 'infinite',
            isFirstSession: isFirstSessionRef.current,
            isPassHolder,
            isStandalone,
            h5Enabled: h5Active,
            sectorsCleared: blitzRunsCompletedRef.current * ROUNDS_PER_GAME,
            attemptsOnClearedSector: 1,
          }
        );
        interstitialSchedulerRef.current = evaluation.nextState;
        if (evaluation.eligible) {
          showInterstitialAd({
            name: 'relic_blitz_break',
            type: 'next',
            isPassHolder,
            isStandalone,
            onDone: () => {
              beginBlitzSession();
            },
          });
          return;
        }
      }
      beginBlitzSession();
    };

    if (!isUnlimited) {
      const check = canPlayInfiniteMode('relic', isPassHolder);
      if (!check.allowed) {
        if (isH5AdsEnabled({ isPassHolder, isStandalone })) {
          setShowBlitzGateModal(true);
          return;
        }
        openPassModal(
          'plans',
          "You've used today's free Blitz mission. Unlock unlimited Blitz runs, past daily archives & ad-free play with the Arcade Pass."
        );
        return;
      }
      incrementDailyInfinitePlays('relic');
    }

    startWithOptionalInterstitial();
  }, [isUnlimited, isPassHolder, isStandalone, openPassModal, beginBlitzSession]);

  // Watch voluntary Rewarded Ad for +1 Extra Blitz Run
  const handleWatchAdForBlitz = useCallback(() => {
    setShowBlitzGateModal(false);
    showRewardedAd({
      name: 'relic_extra_blitz',
      isPassHolder,
      isStandalone,
      onReward: () => {
        grantRewardedInfinitePlay('relic');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('relic');
        trackMonetizationEvent('relic_blitz_rewarded', { source: 'rewarded_ad' });
        beginBlitzSession();
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Blitz missions & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  }, [isPassHolder, isStandalone, beginBlitzSession, openPassModal]);

  // Handle pin placement on map
  const handlePinChange = (coords) => {
    if (isLocked) return;
    soundEngine.playTap();
    setUserPin(coords);
    userPinRef.current = coords;
  };

  // Handle year selection from TimelineScrubber
  const handleYearChange = (year) => {
    if (isLocked) return;
    setSelectedYear(year);
    selectedYearRef.current = year;
  };

  // Lock In Coordinates & Year
  const handleLockIn = () => {
    if (!userPin || selectedYear === null || isLocked || !activeRelic) return;

    soundEngine.playTemporalBeam();
    const distanceKm = calculateDistanceKm(
      userPin.lat,
      userPin.lng,
      activeRelic.coordinates.lat,
      activeRelic.coordinates.lng
    );

    const outcome = calculateRelicScore({
      guessedYear: selectedYear,
      exactYear: activeRelic.exactYear,
      distanceKm,
    });

    const { codex: nextCodex, isNewDiscovery } = recordCodexDiscovery(activeRelic, outcome);
    outcome.isNewDiscovery = isNewDiscovery;
    setCodex(nextCodex);

    setRoundResult(outcome);
    setIsLocked(true);
    isLockedRef.current = true;
    setTotalScore((prev) => prev + outcome.totalRoundScore);

    if (outcome.hasResonanceBonus) {
      setTimeout(() => {
        soundEngine.playResonanceBonus();
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 2400);
      }, 350);
    } else if (outcome.totalRoundScore >= 3200) {
      setTimeout(() => soundEngine.playCorrect(), 300);
    } else {
      setTimeout(() => soundEngine.playTap(), 300);
    }
  };

  // Advance to next artifact or finish mission
  const handleNextPod = () => {
    soundEngine.playTap();
    const completedRound = {
      relic: {
        id: activeRelic.id,
        name: activeRelic.name,
        culture: activeRelic.culture,
        region: activeRelic.region,
        exactYear: activeRelic.exactYear,
      },
      userPin,
      guessedYear: selectedYear,
      result: roundResult,
    };

    const nextHistory = [...history, completedRound];
    setHistory(nextHistory);

    if (currentIndex + 1 < ROUNDS_PER_GAME) {
      setCurrentIndex((prev) => prev + 1);
      resetRoundInputs();
    } else {
      const totalElapsed = Math.max(1, (Date.now() - gameStartTimeRef.current) / 1000);
      totalElapsedSecRef.current = totalElapsed;
      const finalScore = totalScore;

      const isDaily = mode === 'daily';
      const isArchive = mode === 'archive';
      const isBlitz = mode === 'blitz';

      const goodRounds = nextHistory.filter((h) => h.result.totalRoundScore >= 3200).length;
      const updatedStats = saveGameScore('relic', finalScore, isDaily, goodRounds);
      setStats(updatedStats);

      if (isDaily) {
        persistDailyRecord(todayKey, {
          dateKey: todayKey,
          puzzleNum: runMeta.puzzleNum,
          totalScore: finalScore,
          elapsedSec: Math.round(totalElapsed),
          history: nextHistory,
        });
      }

      if (isArchive && runMeta.dateKey) {
        saveArchiveScore('relic', runMeta.dateKey, finalScore);
      }

      if (isBlitz) {
        blitzRunsCompletedRef.current += 1;
      }

      if (finalScore >= 18000) {
        soundEngine.playBullseye();
        setShowConfetti(true);
      } else {
        soundEngine.playCorrect();
      }

      setMode('game_over');
    }
  };

  // Rank determination
  const getRank = (score) => {
    if (score >= 21500)
      return { title: 'Master Curator', tier: 'S', color: 'text-amber-400', border: 'border-amber-500/40' };
    if (score >= 17000)
      return { title: 'Senior Archivist', tier: 'A', color: 'text-emerald-400', border: 'border-emerald-500/40' };
    if (score >= 12000)
      return { title: 'Field Specialist', tier: 'B', color: 'text-sky-400', border: 'border-sky-500/40' };
    if (score >= 7000)
      return { title: 'Vault Salvager', tier: 'C', color: 'text-indigo-400', border: 'border-indigo-500/40' };
    return { title: 'Apprentice', tier: 'D', color: 'text-rose-400', border: 'border-rose-500/40' };
  };

  const buildChallengeUrl = () => {
    const isItchHost =
      typeof window !== 'undefined' &&
      (window.location.hostname.includes('itch') ||
        window.location.hostname.includes('hwcdn.net') ||
        window.location.protocol === 'file:');
    const origin =
      typeof window !== 'undefined' && window.location.origin && !isItchHost
        ? window.location.origin
        : 'https://minty.red';
    const challengeMode = runMeta.originMode === 'blitz' ? 'blitz' : 'daily';
    const code = encodeChallenge(
      'relic',
      runMeta.seed,
      totalScore,
      totalElapsedSecRef.current,
      challengeMode
    );
    return { code, url: `${origin}/relic?c=${code}` };
  };

  // Dual-Axis Viral Share Card Builder
  const handleShare = async () => {
    soundEngine.playTap();
    const rank = getRank(totalScore);
    const { code, url } = buildChallengeUrl();

    const headerLabel =
      runMeta.originMode === 'blitz'
        ? 'R.E.L.I.C. // Blitz'
        : `R.E.L.I.C. #${runMeta.puzzleNum || todayPuzzleNum}`;

    const dualAxisRows = history
      .map((h, i) => `📍${h.result.geoEmoji || h.result.emoji} ⏳${h.result.chronoEmoji || h.result.emoji} #${i + 1}`)
      .join('\n');

    const badges = [`${rank.tier}-Rank`, `${Math.round(totalElapsedSecRef.current)}s`];
    if (stats.currentStreak > 1 && runMeta.originMode === 'daily') {
      badges.push(`🔥 ${stats.currentStreak}d Streak`);
    }

    const lines = [
      `⚡ ${headerLabel} — ${totalScore.toLocaleString()} / ${MAX_GAME_SCORE.toLocaleString()}`,
      dualAxisRows,
      badges.join(' • '),
      `Play 👉 ${url}`,
    ];

    const text = lines.join('\n');
    const res = await shareResult({
      gameTitle: 'RELIC',
      score: totalScore,
      total: MAX_GAME_SCORE,
      timeSeconds: totalElapsedSecRef.current,
      streak: stats.currentStreak,
      challengeCode: code,
      customText: text,
    });

    if (res.success || res.method === 'clipboard') {
      setCopyFeedback('Debrief copied to clipboard!');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  // Head-to-Head Challenge Link Builder (Exact 5-Artifact Parity)
  const handleCreateChallenge = async () => {
    soundEngine.playTap();
    const { url } = buildChallengeUrl();
    const modeLabel =
      runMeta.originMode === 'blitz'
        ? 'R.E.L.I.C. Blitz'
        : `R.E.L.I.C. #${runMeta.puzzleNum || todayPuzzleNum}`;
    const text = `⏳ I scored ${totalScore.toLocaleString()} / ${MAX_GAME_SCORE.toLocaleString()} in ${modeLabel}! Can you beat my score on the exact same 5 artifacts?\n👉 ${url}`;
    const success = await copyShareText(text);
    if (success) {
      setCopyFeedback('Challenge link copied to clipboard!');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const blitzCheck = canPlayInfiniteMode('relic', isPassHolder);
  const codexDiscoveredCount = Object.keys(codex || {}).length;
  const totalArtifactsCount = artifactsPool.length || 365;

  // Shared modals rendered across Menu / Gameplay / Debrief
  const sharedModals = (
    <>
      <GameArchivePicker
        gameSlug="relic"
        isOpen={showArchivePicker}
        onClose={() => setShowArchivePicker(false)}
        onSelectDate={startArchiveDate}
        launchYear={2026}
        launchMonth={10}
      />

      <VaultCodexModal
        isOpen={showCodexModal}
        onClose={() => setShowCodexModal(false)}
        artifacts={artifactsPool}
        codex={codex}
      />

      {showBlitzGateModal && (
        <div
          onClick={() => setShowBlitzGateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 border border-cyan-500/40 p-5 text-center shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
                Daily Free Blitz Used
              </span>
              <button
                type="button"
                onClick={() => setShowBlitzGateModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-lg font-black text-white">Play Another Blitz Mission?</h3>
              <p className="text-xs text-slate-400 mt-1">
                Watch a short video ad for +1 Blitz run, or unlock unlimited Blitz, Daily Archives &amp; ad-free play with the Arcade Pass.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleWatchAdForBlitz}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch Short Ad (+1 Blitz)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowBlitzGateModal(false);
                  openPassModal(
                    'plans',
                    'Unlock unlimited Blitz runs, past daily archives & ad-free play with the Arcade Pass.'
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Crown className="w-4 h-4" />
                <span>Unlock Arcade Pass ($9.99/yr)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // ----------------------------------------------------
  // SCREEN 1: MAIN MENU
  // ----------------------------------------------------
  if (mode === 'menu') {
    return (
      <GameContainer
        title="R.E.L.I.C."
        subtitle={`Daily #${todayPuzzleNum}`}
        onHome={onHome}
        streak={stats.currentStreak}
        desktopRailGame={isStandalone ? null : 'relic'}
        className="bg-[#050a18] select-none"
      >
        <div className="flex-1 flex flex-col justify-center items-center text-center px-2 py-2">
          {/* Vane Vault Multi-Pod Stasis Carousel Hero */}
          <VaneVaultHero className="mb-2.5" />

          <h2 className="text-2xl font-black tracking-tight text-white uppercase mb-0.5">
            R.E.L.I.C.
          </h2>
          <p className="text-[11px] font-mono font-bold text-cyan-400 tracking-wider uppercase mb-3">
            Pinpoint the Place • Dial In the Year
          </p>

          <div className="w-full p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-left text-xs leading-relaxed text-slate-300 mb-4">
            <p>
              <span className="text-cyan-300 font-bold">Viktor Vane&apos;s vault is open.</span> Study each artifact&apos;s photo and physical lab specs, drop a pin where it came from, and dial in when it was made.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="w-full space-y-2.5">
            {isDailyLockedToday ? (
              <div className="w-full space-y-1.5">
                <button
                  onClick={openCompletedDailyDebrief}
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-500/15 border border-emerald-400/50 hover:bg-emerald-500/20 text-emerald-200 font-black text-sm tracking-wide uppercase flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Daily #{todayPuzzleNum} Complete • View Results</span>
                </button>
                <div className="text-[10px] font-mono text-slate-400">
                  Next Daily in <span className="text-cyan-300 font-bold">{nextDailyCountdown}</span> UTC
                </div>
              </div>
            ) : (
              <button
                onClick={startDaily}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-sm tracking-wide uppercase flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(0,240,255,0.35)] active:scale-[0.98] transition-all"
              >
                <Calendar className="w-4 h-4" />
                <span>Daily Mission #{todayPuzzleNum}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/20 font-mono">
                  UNTIMED
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleLaunchBlitz}
                className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700/80 hover:border-amber-400/60 text-slate-200 font-bold text-xs tracking-wide uppercase flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>Blitz (45s)</span>
                </span>
                <span className="text-[9px] font-mono text-slate-400 normal-case">
                  {isUnlimited
                    ? 'Unlimited'
                    : blitzCheck.allowed
                    ? '1 Free Today'
                    : 'Watch Ad / Pass'}
                </span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowArchivePicker(true);
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700/80 hover:border-cyan-400/60 text-slate-200 font-bold text-xs tracking-wide uppercase flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Archive</span>
                </span>
                <span className="text-[9px] font-mono text-slate-400 normal-case">
                  Past Dailies
                </span>
              </button>
            </div>

            <button
              onClick={() => {
                soundEngine.playTap();
                setShowCodexModal(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900/75 border border-slate-800 hover:border-cyan-500/40 text-slate-200 font-bold text-xs tracking-wide uppercase flex items-center justify-between active:scale-[0.98] transition-all"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                <span>Vault Codex</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-300 font-bold">
                {codexDiscoveredCount} / {totalArtifactsCount} Restored
              </span>
            </button>
          </div>

          {/* Stats Bar */}
          <div className="mt-4 grid grid-cols-3 gap-2 w-full text-center">
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
              <div className="text-[10px] text-slate-400 font-mono">HIGH SCORE</div>
              <div className="text-sm font-black text-white">{stats.highScore.toLocaleString()}</div>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
              <div className="text-[10px] text-slate-400 font-mono">MISSIONS</div>
              <div className="text-sm font-black text-white">{stats.gamesPlayed}</div>
            </div>
            <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
              <div className="text-[10px] text-slate-400 font-mono">STREAK</div>
              <div className="text-sm font-black text-amber-400">{stats.currentStreak} 🔥</div>
            </div>
          </div>
        </div>

        <AdBanner game="relic" onSelectGame={onSelectGame} />

        {/* Below-the-Fold Editorial & SEO Section (Zero impact on above-the-fold play flow) */}
        <section
          aria-label="About R.E.L.I.C."
          className="w-full mt-4 pt-3 border-t border-slate-800/70 text-left"
        >
          <details className="group rounded-xl bg-slate-900/50 border border-slate-800/80 px-3 py-2.5 text-xs text-slate-400">
            <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] font-mono font-bold text-slate-300 uppercase tracking-wider">
              <span>About R.E.L.I.C. &amp; How to Play</span>
              <ChevronRight className="w-3.5 h-3.5 text-cyan-400 transition-transform group-open:rotate-90" />
            </summary>
            <div className="mt-2.5 space-y-2 text-[11px] leading-relaxed text-slate-400">
              <p>
                <strong className="text-slate-200">R.E.L.I.C.</strong> is a free daily archaeology and ancient history guessing game featuring {totalArtifactsCount} real public-domain museum artifacts spanning 3000 BCE to 1900 CE across every major world civilization.
              </p>
              <p>
                Each daily puzzle presents 5 curated treasures from distinct world regions with observable physical lab specs—object type, dimensions, and material—without giving away the culture or country. Drop a pin on the interactive world map, dial in the creation year on the chronological scrubber, and earn up to 5,000 points per artifact (including a +1,000 Temporal Resonance Bonus for nailing both place and era).
              </p>
              <p>
                Play the untimed <strong className="text-slate-200">Daily Mission</strong> to build your streak and restore all {totalArtifactsCount} artifacts into your <strong className="text-slate-200">Vault Codex</strong>, test your reflexes in 45-second <strong className="text-slate-200">Blitz Mode</strong>, or challenge friends to beat your score on the exact same 5 relics.
              </p>
            </div>
          </details>
        </section>

        {sharedModals}
      </GameContainer>
    );
  }

  // ----------------------------------------------------
  // SCREEN 2: GAME OVER / DEBRIEFING
  // ----------------------------------------------------
  if (mode === 'game_over') {
    const rank = getRank(totalScore);
    const beatChallenger =
      challengeData && typeof challengeData.challengerScore === 'number'
        ? totalScore > challengeData.challengerScore
        : null;

    const runLabel =
      runMeta.originMode === 'blitz'
        ? 'Blitz Salvage (45s)'
        : runMeta.originMode === 'archive'
        ? `Archive • ${runMeta.dateKey}`
        : `Daily Mission #${runMeta.puzzleNum || todayPuzzleNum}`;

    return (
      <GameContainer
        title="R.E.L.I.C."
        subtitle="Mission Debrief"
        onHome={onHome}
        streak={stats.currentStreak}
        showConfetti={showConfetti}
        desktopRailGame={isStandalone ? null : 'relic'}
        className="bg-[#050a18] select-none"
      >
        <div className="flex-1 flex flex-col justify-center items-center text-center px-2 py-3">
          <div className="flex items-center gap-1.5 flex-wrap justify-center mb-2">
            <div
              className={`px-3 py-1 rounded-full bg-slate-900 border ${rank.border} text-xs font-mono font-bold ${rank.color} uppercase`}
            >
              {rank.tier}-Rank • {rank.title}
            </div>
          </div>

          <h2 className="text-3xl font-black text-white tracking-tight mb-0.5">
            {totalScore.toLocaleString()}{' '}
            <span className="text-xs text-slate-400">/ {MAX_GAME_SCORE.toLocaleString()} PTS</span>
          </h2>
          <p className="text-[11px] text-slate-400 font-mono mb-3">
            {runLabel} • {formatClock(totalElapsedSecRef.current)}
          </p>

          {/* Challenge Verdict Banner */}
          {challengeData && (
            <div
              className={`w-full mb-3 p-2.5 rounded-xl border text-xs font-mono font-bold ${
                beatChallenger
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/50 text-amber-200'
              }`}
            >
              {beatChallenger
                ? `🏆 You beat the challenger (${challengeData.challengerScore.toLocaleString()} pts)!`
                : `⚔️ Challenger scored ${challengeData.challengerScore.toLocaleString()} pts — close call!`}
            </div>
          )}

          {/* Artifact Result Cards */}
          <div className="w-full space-y-2 mb-4">
            {history.map((h, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-left gap-2"
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="flex flex-col text-xs leading-none gap-0.5 shrink-0 font-mono">
                    <span title="Location Accuracy">📍{h.result.geoEmoji || h.result.emoji}</span>
                    <span title="Year Accuracy">⏳{h.result.chronoEmoji || h.result.emoji}</span>
                  </div>
                  <div className="truncate">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{h.relic.name}</span>
                      {h.result.isNewDiscovery && (
                        <span className="shrink-0 px-1 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/40 text-[8px] font-mono font-bold text-emerald-300 uppercase">
                          NEW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono truncate">
                      {formatYear(h.relic.exactYear)} •{' '}
                      {h.result.distanceKm !== null
                        ? `${Math.round(h.result.distanceKm).toLocaleString()} km`
                        : 'No pin'}
                      {h.result.yearError !== null ? ` • ±${h.result.yearError} yrs` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-xs font-mono font-black text-cyan-300">
                    +{h.result.totalRoundScore.toLocaleString()}
                  </div>
                  {h.result.hasResonanceBonus && (
                    <div className="text-[9px] font-mono text-amber-400 font-bold">RESONANCE</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {runMeta.originMode === 'daily' && (
            <div className="mb-3 text-[11px] font-mono text-slate-400">
              Next Daily Mission in{' '}
              <span className="text-cyan-300 font-bold">{nextDailyCountdown}</span> UTC
            </div>
          )}

          {/* Share, Challenge, Archive & Blitz buttons */}
          <div className="w-full space-y-2">
            <button
              onClick={handleShare}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.3)] active:scale-[0.98] transition-all"
            >
              <Share2 className="w-4 h-4" />
              <span>Share Dual-Axis Debrief</span>
            </button>

            <button
              onClick={handleCreateChallenge}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-slate-200 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <Swords className="w-4 h-4 text-cyan-400" />
              <span>Challenge a Friend (Same 5 Relics)</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={handleLaunchBlitz}
                className="py-2.5 px-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-amber-400/50 text-slate-200 font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Blitz</span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowArchivePicker(true);
                }}
                className="py-2.5 px-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-cyan-400/50 text-slate-200 font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <History className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Archive</span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowCodexModal(true);
                }}
                className="py-2.5 px-2 rounded-xl bg-slate-900/70 border border-slate-800 hover:border-emerald-400/50 text-slate-200 font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{codexDiscoveredCount}/{totalArtifactsCount}</span>
              </button>
            </div>
          </div>

          {copyFeedback && (
            <div className="mt-3 text-xs font-mono text-cyan-400 animate-bounce">
              {copyFeedback}
            </div>
          )}
        </div>

        <NextGameDrawer currentGameSlug="relic" onSelectGame={onSelectGame} />
        <AdBanner game="relic" format="rectangle" onSelectGame={onSelectGame} className="mt-3" />
        {sharedModals}
      </GameContainer>
    );
  }

  // ----------------------------------------------------
  // SCREEN 3: ACTIVE GAMEPLAY (PORTRAIT LAYOUT, ZERO SCROLL CRUSH)
  // ----------------------------------------------------
  const targetCoords =
    isLocked && activeRelic
      ? { lat: activeRelic.coordinates.lat, lng: activeRelic.coordinates.lng, label: activeRelic.region }
      : null;

  const timerColor =
    timeLeft <= 5
      ? 'text-rose-500 border-rose-500/50 bg-rose-500/10 animate-pulse'
      : timeLeft <= 15
      ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
      : 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10';

  const timerProgress = (timeLeft / BLITZ_ROUND_SECONDS) * 100;

  const isReadyToLock = Boolean(userPin && selectedYear !== null);
  const lockInCtaText = !userPin && selectedYear === null
    ? 'Drop Origin Pin & Dial Year'
    : !userPin
    ? 'Drop Origin Pin on Map'
    : selectedYear === null
    ? 'Dial Creation Year Below'
    : 'Lock In Coordinates & Year';

  return (
    <GameContainer
      title="R.E.L.I.C."
      subtitle={`ARTIFACT ${currentIndex + 1}/${ROUNDS_PER_GAME} • ${totalScore.toLocaleString()} PTS`}
      streak={stats.currentStreak}
      onHome={onHome}
      showConfetti={showConfetti}
      desktopRailGame={isStandalone ? null : 'relic'}
      className="bg-[#050a18] select-none"
      viewboxClassName="px-2 py-1 pb-2"
    >
      {/* Challenge Target Pill */}
      {challengeData && (
        <div className="w-full px-1 mb-1 flex items-center justify-between text-[10px] font-mono bg-amber-500/10 border border-amber-500/30 rounded-lg py-1 px-2.5 text-amber-200">
          <span className="flex items-center gap-1 font-bold">
            <Swords className="w-3 h-3 text-amber-400" />
            CHALLENGE MODE
          </span>
          <span>Target: {challengeData.challengerScore.toLocaleString()} pts</span>
        </div>
      )}

      {/* 1. Status Header: Countdown in Blitz, Calm Elapsed Clock in Daily/Archive */}
      <div className="w-full flex-shrink-0 mb-1.5 px-1">
        <div className="flex items-center justify-between pb-1">
          {runMeta.isTimed ? (
            <>
              <div
                className={`px-2 py-0.5 rounded-full border text-[11px] font-mono font-bold flex items-center gap-1 ${timerColor}`}
              >
                <Clock className="w-3 h-3" />
                <span>{timeLeft}s</span>
              </div>
              <div className="text-[10px] font-mono font-bold text-amber-300 uppercase">
                BLITZ SALVAGE • {timerProgress.toFixed(0)}%
              </div>
            </>
          ) : (
            <>
              <div className="px-2 py-0.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-[10px] font-mono font-bold text-cyan-300 uppercase">
                {runMeta.originMode === 'archive'
                  ? `ARCHIVE • ${runMeta.dateKey}`
                  : `DAILY #${runMeta.puzzleNum || todayPuzzleNum} • UNTIMED`}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-slate-300">
                <Clock className="w-3 h-3 text-cyan-400" />
                <span>{formatClock(elapsedSec)}</span>
              </div>
            </>
          )}
        </div>

        {runMeta.isTimed && (
          <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ${
                timeLeft <= 5 ? 'bg-rose-500' : timeLeft <= 15 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
              style={{ width: `${timerProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* Main Play Field: 2 TOP (Photo + Lab Specs), 3 MIDDLE (Map), 4 BOTTOM (Scrubber or Reveal) */}
      <div className="relative flex-1 w-full flex flex-col min-h-0">
        {/* 2. TOP: Artifact Viewer & Observable Physical Lab Specs */}
        <div className="relative px-1 pb-1.5 flex-shrink-0 z-10 space-y-1.5">
          <div
            onClick={() => {
              soundEngine.playTap();
              setInspectModalOpen(true);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                soundEngine.playTap();
                setInspectModalOpen(true);
              }
            }}
            className="relative w-full h-36 rounded-xl overflow-hidden border border-cyan-500/30 bg-slate-950 flex items-center justify-center group shadow-[0_0_15px_rgba(0,240,255,0.12)] cursor-pointer active:scale-[0.99] transition-transform"
            title="Tap to Inspect High-Res Artifact"
          >
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/35 pointer-events-none z-10" />

            <img
              src={resolveRelicImageUrl(activeRelic)}
              alt={isLocked ? activeRelic.name : `Unidentified ${activeRelic.objectType}`}
              className="w-full h-full object-contain bg-black group-hover:scale-105 transition-transform duration-300"
              loading="eager"
              referrerPolicy="no-referrer"
            />

            {/* Top Overlay: Specimen Tag (pre-lock) or Culture (post-lock) + Zoom Button */}
            <div className="absolute top-2 left-2 right-2 flex items-center justify-between z-20 pointer-events-none">
              <span className="px-2 py-0.5 rounded bg-slate-950/85 border border-cyan-500/40 text-[9px] font-mono font-bold text-cyan-300 uppercase tracking-wider backdrop-blur truncate max-w-[70%]">
                {isLocked ? activeRelic.culture : `SPECIMEN #${currentIndex + 1} • ${activeRelic.objectType}`}
              </span>

              <div className="p-1 px-1.5 rounded bg-slate-950/85 border border-slate-700 text-slate-200 group-hover:text-cyan-400 group-hover:border-cyan-500/50 backdrop-blur flex items-center gap-1 text-[9px] font-mono transition-colors">
                <Maximize2 className="w-3 h-3" />
                <span>ZOOM</span>
              </div>
            </div>

            {/* Bottom Overlay: Post-Lock Identity Reveal ONLY */}
            {isLocked && (
              <div className="absolute bottom-2 left-2 right-2 z-20 pointer-events-none">
                <h3 className="text-xs font-black text-white truncate drop-shadow-md">
                  {activeRelic.name}
                </h3>
              </div>
            )}
          </div>

          {/* Observable Physical Lab Specs (Visible Pre-Lock-In) */}
          {!isLocked && (
            <div className="rounded-xl bg-slate-900/85 border border-slate-800 px-2.5 py-2 space-y-1.5">
              <div className="flex items-center gap-1.5 min-w-0 text-[10px] font-mono text-slate-300">
                <Ruler className="w-3 h-3 text-cyan-400 shrink-0" />
                <span className="truncate font-semibold text-white">{activeRelic.dimensions}</span>
              </div>

              <div className="flex items-start gap-1.5 text-[10px] font-mono text-slate-300 leading-snug">
                <Layers className="w-3 h-3 text-cyan-400 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{activeRelic.labMaterial}</span>
              </div>
            </div>
          )}
        </div>

        {/* 3. MIDDLE: Interactive Tactical Leaflet Map */}
        <div className="flex-1 w-full relative px-1 py-0.5 flex flex-col min-h-[155px] z-0">
          <div className="relative w-full h-full rounded-xl overflow-hidden border border-cyan-500/30 bg-[#050a18] shadow-[inset_0_0_20px_rgba(0,0,0,0.8)]">
            <RelicLeafletMap
              targetCoords={targetCoords}
              userPin={userPin}
              onPinChange={handlePinChange}
              isLocked={isLocked}
              className="w-full h-full"
            />
          </div>
        </div>

        {/* 4. BOTTOM: Timeline Scrubber & Lock-In OR Round Reveal Card */}
        <div className="w-full flex-shrink-0 pt-2 pb-1 px-1 bg-slate-950/90 z-20">
          {!isLocked ? (
            <div className="space-y-2">
              <TimelineScrubber
                value={selectedYear}
                onChange={handleYearChange}
                disabled={isLocked}
              />

              <button
                onClick={handleLockIn}
                disabled={!isReadyToLock}
                className={`w-full h-11 rounded-xl font-black text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-all ${
                  !isReadyToLock
                    ? 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                    : 'bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 hover:from-cyan-300 hover:to-indigo-500 text-slate-950 shadow-[0_0_22px_rgba(0,240,255,0.4)] active:scale-[0.98]'
                }`}
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>{lockInCtaText}</span>
              </button>
            </div>
          ) : (
            /* Locked-In Full Reveal Card */
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-left">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-bold text-white truncate">
                      {activeRelic.name}
                    </span>
                    {roundResult.isNewDiscovery && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[8px] font-mono font-bold text-emerald-300 uppercase">
                        New to Codex
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-black text-cyan-300 shrink-0">
                    +{roundResult.totalRoundScore.toLocaleString()} PTS
                  </span>
                </div>

                {roundResult.timeExpired && (
                  <div className="mb-1.5 text-[10px] font-mono text-rose-400 font-bold">
                    ⏱ Time expired — 50% score penalty applied
                  </div>
                )}

                {/* Dual-Axis Accuracy Breakdown */}
                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-300">
                  <div className="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">📍 {roundResult.geoEmoji} Origin</div>
                    <div className="text-white font-bold">
                      {roundResult.distanceKm !== null
                        ? `${Math.round(roundResult.distanceKm).toLocaleString()} km`
                        : 'No Pin'}
                    </div>
                    <div className="text-cyan-400">
                      +{roundResult.geoScore.toLocaleString()} / {MAX_AXIS_SCORE.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">⏳ {roundResult.chronoEmoji} Year</div>
                    <div className="text-white font-bold">{formatYear(activeRelic.exactYear)}</div>
                    <div className="text-cyan-400">
                      {roundResult.yearError !== null ? `±${roundResult.yearError} yrs • ` : ''}+
                      {roundResult.chronoScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Honest Unclipped Temporal Resonance Bonus Banner */}
                {roundResult.hasResonanceBonus && (
                  <div className="mt-2 py-1 px-2 rounded-lg bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border border-amber-400/50 flex items-center justify-between text-amber-300 text-[11px] font-mono font-bold">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>TEMPORAL RESONANCE BONUS</span>
                    </div>
                    <span>+{roundResult.resonanceBonusPts.toLocaleString()} PTS</span>
                  </div>
                )}

                {/* Curator's Historical Provenance Note */}
                <div className="mt-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800 text-[10px] text-slate-300 leading-snug">
                  <span className="text-cyan-300 font-mono font-bold">ARCHIVAL NOTE: </span>
                  {activeRelic.historicalProvenanceFact}
                </div>
              </div>

              <button
                onClick={handleNextPod}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.3)] active:scale-[0.98] transition-all"
              >
                <span>
                  {currentIndex + 1 < ROUNDS_PER_GAME
                    ? `Next Artifact (${currentIndex + 2}/${ROUNDS_PER_GAME})`
                    : 'View Mission Debrief'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* 5. TAP-TO-ZOOM INSPECT MODAL (Never auto-opens; spoiler-free before Lock-In) */}
        {inspectModalOpen && activeRelic && (
          <div className="absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-md flex flex-col p-3 rounded-xl border border-slate-800 animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 flex-shrink-0">
              <div className="min-w-0 pr-2">
                <h4 className="text-sm font-black text-white uppercase truncate">
                  {isLocked ? activeRelic.name : `Specimen #${currentIndex + 1} Inspection`}
                </h4>
                <p className="text-[10px] text-cyan-400 font-mono truncate">
                  {isLocked
                    ? `${activeRelic.culture} • ${formatYear(activeRelic.exactYear)}`
                    : activeRelic.objectType}
                </p>
              </div>
              <button
                onClick={() => {
                  soundEngine.playTap();
                  setInspectModalOpen(false);
                }}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2.5 flex flex-col items-center min-h-0">
              <div className="w-full max-h-[42vh] rounded-xl overflow-hidden border border-cyan-500/30 bg-black flex items-center justify-center mb-3 flex-shrink-0">
                <img
                  src={resolveRelicImageUrl(activeRelic)}
                  alt={isLocked ? activeRelic.name : activeRelic.objectType}
                  className="w-full h-auto max-h-[42vh] object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              {!isLocked ? (
                /* Pre-Lock-In Observable Lab Specs Only */
                <div className="w-full space-y-2 text-xs leading-relaxed text-slate-300 text-left">
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-slate-400">TYPE:</span>
                      <span className="text-white font-bold">{activeRelic.objectType}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="text-slate-400">SCALE:</span>
                      <span className="text-white font-bold">{activeRelic.dimensions}</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-slate-400">MATERIAL: </span>
                        <span className="text-white">{activeRelic.labMaterial}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Post-Lock-In Full Museum Record */
                <div className="w-full space-y-2.5 text-xs leading-relaxed text-slate-300 text-left">
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[10px] font-mono text-cyan-400 font-bold block mb-1">
                      ORIGIN &amp; PROVENANCE:
                    </span>
                    <p className="text-white font-semibold mb-1">{activeRelic.region}</p>
                    <p className="text-slate-300">{activeRelic.historicalProvenanceFact}</p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                    <span className="text-[10px] font-mono text-cyan-400 font-bold block mb-1">
                      VANE VAULT LOG:
                    </span>
                    <p className="text-slate-400 font-mono text-[11px] italic">
                      {activeRelic.vaneVaultLog}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                soundEngine.playTap();
                setInspectModalOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_0_15px_rgba(0,240,255,0.25)] active:scale-[0.98] transition-all"
            >
              Return to Map
            </button>
          </div>
        )}
      </div>

      {sharedModals}
    </GameContainer>
  );
}
