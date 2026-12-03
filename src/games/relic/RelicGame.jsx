import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
import { MuseumGalleryHero } from './components/MuseumGalleryHero';
import { TimelineScrubber } from './components/TimelineScrubber';
import {
  VaultCodexModal,
  getRelicCodex,
  recordCodexDiscovery,
} from './components/VaultCodexModal';
import { calculateDistanceKm } from '../../shared/components/VectorMap';
import { GameContainer } from '../../shared/components/GameContainer';
import { NextGameDrawer } from '../../shared/components/NextGameDrawer';
import { DailyPercentileChart } from '../../shared/components/DailyPercentileChart';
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

const TIMED_ROUND_SECONDS = 45;
const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V'];

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShareDuration(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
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
  const [history, setHistory] = useState([]);

  // User input state
  const [userPin, setUserPin] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);

  // Round flow & timer state
  const [isLocked, setIsLocked] = useState(false);
  const [roundResult, setRoundResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(TIMED_ROUND_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [artifactImgLoaded, setArtifactImgLoaded] = useState(false);

  // Modals & UI feedback
  const [showArchivePicker, setShowArchivePicker] = useState(false);
  const [showCodexModal, setShowCodexModal] = useState(false);
  const [showTimedGateModal, setShowTimedGateModal] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(null);
  const [nextDailyCountdown, setNextDailyCountdown] = useState(() =>
    getTimeUntilNextUtcMidnight()
  );

  // Mutable refs to prevent stale closures in timers & schedulers
  const artifactsPoolRef = useRef(artifactsPool);
  artifactsPoolRef.current = artifactsPool;
  const timerRef = useRef(null);
  const gameStartTimeRef = useRef(0);
  const totalElapsedSecRef = useRef(0);
  const userPinRef = useRef(null);
  const selectedYearRef = useRef(null);
  const activeRelicRef = useRef(null);
  const isLockedRef = useRef(false);
  const isFirstSessionRef = useRef((stats?.gamesPlayed || 0) === 0);
  const timedRunsCompletedRef = useRef(0);
  const interstitialSchedulerRef = useRef({
    runStartAt: 0,
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });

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

  // Compute today's Daily 5 IDs so MuseumGalleryHero strictly excludes them (zero spoilers)
  const todayDailyIds = useMemo(() => {
    if (!artifactsPool || artifactsPool.length === 0) return [];
    const dailyDeck = getDailyDeck(artifactsPool, todayKey);
    // Preload Round 1 & 2 artifact images silently so gameplay opens without a blank frame
    if (typeof window !== 'undefined') {
      dailyDeck.slice(0, 2).forEach((art) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = resolveRelicImageUrl(art);
      });
    }
    return dailyDeck.map((a) => a.id);
  }, [artifactsPool, todayKey]);

  const activeRelic = deck[currentIndex] || null;
  activeRelicRef.current = activeRelic;
  userPinRef.current = userPin;
  selectedYearRef.current = selectedYear;
  isLockedRef.current = isLocked;

  useEffect(() => {
    setArtifactImgLoaded(false);
  }, [activeRelic?.id]);

  // Close RELIC modals with Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (inspectModalOpen) {
        setInspectModalOpen(false);
      } else if (showArchivePicker) {
        setShowArchivePicker(false);
      } else if (showCodexModal) {
        setShowCodexModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectModalOpen, showArchivePicker, showCodexModal]);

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

  const resetRoundInputs = useCallback(() => {
    setUserPin(null);
    userPinRef.current = null;
    setSelectedYear(null);
    selectedYearRef.current = null;
    setIsLocked(false);
    isLockedRef.current = false;
    setRoundResult(null);
    setTimeLeft(TIMED_ROUND_SECONDS);
    setInspectModalOpen(false);
  }, []);

  // Auto-resolve round if Timed Appraisal countdown hits 0 (reads live refs, never stale)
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

  // Launch Challenge Mode (exact 5-artifact parity for both Daily and Timed challenges)
  const startChallenge = useCallback(
    async (decoded) => {
      soundEngine.playTap();
      const pool =
        artifactsPoolRef.current.length > 0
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

  // Active gameplay clock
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
    const pool =
      artifactsPoolRef.current.length > 0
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
    const pool =
      artifactsPoolRef.current.length > 0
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

  // Launch Timed Appraisal core (45s countdown, deterministic seed for challenge sharing)
  const beginTimedSession = useCallback(async () => {
    setChallengeData(null);
    const pool =
      artifactsPoolRef.current.length > 0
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

  // Launch Timed Appraisal with daily cap, Rewarded Ad gate, & Hook-Then-Cadence Interstitial
  const handleLaunchTimed = useCallback(() => {
    soundEngine.playTap();

    const startWithOptionalInterstitial = () => {
      const h5Active = isH5AdsEnabled({ isPassHolder, isStandalone });
      if (timedRunsCompletedRef.current > 0) {
        const evaluation = evaluateWarpCheckpointEligibility(
          interstitialSchedulerRef.current,
          {
            now: Date.now(),
            mode: 'infinite',
            isFirstSession: isFirstSessionRef.current,
            isPassHolder,
            isStandalone,
            h5Enabled: h5Active,
            sectorsCleared: timedRunsCompletedRef.current * ROUNDS_PER_GAME,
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
              beginTimedSession();
            },
          });
          return;
        }
      }
      beginTimedSession();
    };

    if (!isUnlimited) {
      const check = canPlayInfiniteMode('relic', isPassHolder);
      if (!check.allowed) {
        if (isH5AdsEnabled({ isPassHolder, isStandalone })) {
          setShowTimedGateModal(true);
          return;
        }
        openPassModal(
          'plans',
          "You've used today's free Timed Appraisal. Unlock unlimited Timed runs, past daily archives & ad-free play with the Arcade Pass."
        );
        return;
      }
      incrementDailyInfinitePlays('relic');
    }

    startWithOptionalInterstitial();
  }, [isUnlimited, isPassHolder, isStandalone, openPassModal, beginTimedSession]);

  const handleWatchAdForTimed = useCallback(() => {
    setShowTimedGateModal(false);
    showRewardedAd({
      name: 'relic_extra_blitz',
      isPassHolder,
      isStandalone,
      onReward: () => {
        grantRewardedInfinitePlay('relic');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('relic');
        trackMonetizationEvent('relic_blitz_rewarded', { source: 'rewarded_ad' });
        beginTimedSession();
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Timed Appraisals & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  }, [isPassHolder, isStandalone, beginTimedSession, openPassModal]);

  // Handle compass pin placement on atlas
  const handlePinChange = (coords) => {
    if (isLocked) return;
    if (soundEngine.playRelicPinDrop) soundEngine.playRelicPinDrop();
    else soundEngine.playTap();
    setUserPin(coords);
    userPinRef.current = coords;
  };

  const handleYearChange = (year) => {
    if (isLocked) return;
    setSelectedYear(year);
    selectedYearRef.current = year;
  };

  // Submit Appraisal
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
      }, 320);
    } else if (outcome.totalRoundScore >= 3200) {
      setTimeout(() => soundEngine.playCorrect(), 280);
    }
  };

  const handleNextArtifact = () => {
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
        timedRunsCompletedRef.current += 1;
      }

      if (finalScore >= 18000) {
        soundEngine.playResonanceBonus();
        setShowConfetti(true);
      } else {
        soundEngine.playCorrect();
      }

      setMode('game_over');
    }
  };

  const getRank = (score) => {
    if (score >= 21500)
      return { title: 'Chief Curator', tier: 'S', color: 'text-[#f0d07a]', border: 'border-[#d4af37]/50' };
    if (score >= 17000)
      return { title: 'Senior Archivist', tier: 'A', color: 'text-emerald-300', border: 'border-emerald-500/40' };
    if (score >= 12000)
      return { title: 'Museum Fellow', tier: 'B', color: 'text-slate-200', border: 'border-slate-400/40' };
    if (score >= 7000)
      return { title: 'Field Researcher', tier: 'C', color: 'text-[#d6cec0]', border: 'border-[#524a3e]' };
    return { title: 'Apprentice', tier: 'D', color: 'text-rose-300', border: 'border-rose-500/40' };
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

  // Dual-Axis Museum Archive Share Card
  const handleShare = async () => {
    soundEngine.playTap();
    const rank = getRank(totalScore);
    const { code, url } = buildChallengeUrl();

    const headerLabel =
      runMeta.originMode === 'blitz'
        ? 'RELIC • Timed Appraisal'
        : `RELIC #${runMeta.puzzleNum || todayPuzzleNum}`;

    const dualAxisRows = history
      .map((h, i) => `📍${h.result.geoEmoji || h.result.emoji} ⏳${h.result.chronoEmoji || h.result.emoji} #${i + 1}`)
      .join('\n');

    const badges = [`${rank.tier}-Rank`, formatShareDuration(totalElapsedSecRef.current)];
    if (stats.currentStreak > 1 && runMeta.originMode === 'daily') {
      badges.push(`🔥 ${stats.currentStreak}d Streak`);
    }

    const lines = [
      `🏛️ ${headerLabel}: ${totalScore.toLocaleString()} / ${MAX_GAME_SCORE.toLocaleString()}`,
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
      setCopyFeedback('Appraisal copied to clipboard!');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const handleCreateChallenge = async () => {
    soundEngine.playTap();
    const { url } = buildChallengeUrl();
    const modeLabel =
      runMeta.originMode === 'blitz'
        ? 'RELIC Timed Appraisal'
        : `RELIC #${runMeta.puzzleNum || todayPuzzleNum}`;
    const text = `🏛️ I scored ${totalScore.toLocaleString()} / ${MAX_GAME_SCORE.toLocaleString()} in ${modeLabel}! Can you beat my appraisal on the exact same 5 museum artifacts?\n👉 ${url}`;
    const success = await copyShareText(text);
    if (success) {
      setCopyFeedback('Challenge link copied to clipboard!');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const timedCheck = canPlayInfiniteMode('relic', isPassHolder);
  const codexDiscoveredCount = Object.keys(codex || {}).length;
  const totalArtifactsCount = artifactsPool.length || 365;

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

      {showTimedGateModal && (
        <div
          onClick={() => setShowTimedGateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#161411] via-[#0e0d0b] to-[#161411] border border-[#d4af37]/40 p-5 text-center shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#e5c470]">
                Daily Free Timed Run Used
              </span>
              <button
                type="button"
                onClick={() => setShowTimedGateModal(false)}
                className="p-1 rounded-full text-[#a89f91] hover:text-[#f5f0e6] hover:bg-[#221e18]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3
                className="text-lg font-extrabold text-[#f5f0e6]"
                style={{ fontFamily: "'Cinzel', Georgia, serif" }}
              >
                Start Another Timed Appraisal?
              </h3>
              <p className="text-xs text-[#a89f91] mt-1">
                Watch a short video ad for +1 Timed Appraisal, or unlock unlimited Timed runs, past daily archives &amp; ad-free play with the Arcade Pass.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleWatchAdForTimed}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch Short Ad (+1 Timed Run)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowTimedGateModal(false);
                  openPassModal(
                    'plans',
                    'Unlock unlimited Timed Appraisals, past daily archives & ad-free play with the Arcade Pass.'
                  );
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#d4af37]/10 hover:bg-[#d4af37]/20 border border-[#d4af37]/45 text-[#f0d07a] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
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
  // SCREEN 1: MAIN MENU (OBSIDIAN MUSEUM ARCHIVE)
  // ----------------------------------------------------
  if (mode === 'menu') {
    return (
      <GameContainer
        title="RELIC"
        subtitle={`No. ${String(todayPuzzleNum).padStart(3, '0')} • ${totalArtifactsCount} Artifacts`}
        onHome={onHome}
        streak={stats.currentStreak}
        desktopRailGame={isStandalone ? null : 'relic'}
        theme="obsidian"
        className="bg-[#0c0b0a] text-[#f5f0e6] select-none"
      >
        <div className="flex-1 flex flex-col justify-center items-center text-center px-2 py-2">
          {/* Matted Obsidian & Gold Gallery Plate Frame */}
          <MuseumGalleryHero
            artifacts={artifactsPool}
            excludeIds={todayDailyIds}
            className="mb-3"
          />

          <h2
            className="text-3xl font-extrabold tracking-[0.14em] text-[#f5f0e6] uppercase mb-0.5"
            style={{ fontFamily: "'Cinzel', Georgia, serif" }}
          >
            RELIC
          </h2>
          <p className="text-[10px] font-mono font-bold text-[#d4af37] tracking-[0.18em] uppercase mb-3">
            Place the Origin • Date the Era
          </p>

          <div className="w-full p-3 rounded-xl bg-[#161411] border border-[#2b261f] text-left text-xs leading-relaxed text-[#d6cec0] mb-4">
            <p>
              Five museum treasures each day. Examine each photograph and its physical lab notes, pinpoint where it was crafted on the atlas, and dial in its era.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="w-full space-y-2.5">
            {isDailyLockedToday ? (
              <div className="w-full space-y-1.5">
                <button
                  onClick={openCompletedDailyDebrief}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/55 hover:bg-[#d4af37]/20 text-[#f0d07a] font-black text-sm tracking-wide uppercase flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#d4af37]" />
                  <span>Daily #{todayPuzzleNum} Complete • View Appraisal</span>
                </button>
                <div className="text-[10px] font-mono text-[#a89f91]">
                  Next Daily in <span className="text-[#e5c470] font-bold">{nextDailyCountdown}</span> UTC
                </div>
              </div>
            ) : (
              <button
                onClick={startDaily}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] font-black text-sm tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_8px_26px_rgba(212,175,55,0.22)] active:scale-[0.98] transition-all"
              >
                <Calendar className="w-4 h-4" />
                <span>Play Daily #{todayPuzzleNum}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#120f09]/15 font-mono">
                  UNTIMED
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleLaunchTimed}
                className="py-2.5 px-3 rounded-xl bg-[#171512] border border-[#302a21] hover:border-[#d4af37]/60 text-[#ebe4d5] font-bold text-xs tracking-wide uppercase flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Timed (45s)</span>
                </span>
                <span className="text-[9px] font-mono text-[#a89f91] normal-case">
                  {isUnlimited
                    ? 'Unlimited'
                    : timedCheck.allowed
                    ? '1 Free Today'
                    : 'Watch Ad / Pass'}
                </span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowArchivePicker(true);
                }}
                className="py-2.5 px-3 rounded-xl bg-[#171512] border border-[#302a21] hover:border-[#d4af37]/60 text-[#ebe4d5] font-bold text-xs tracking-wide uppercase flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-all"
              >
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[#e5c470]" />
                  <span>Archive</span>
                </span>
                <span className="text-[9px] font-mono text-[#a89f91] normal-case">
                  Past Dailies
                </span>
              </button>
            </div>

            <button
              onClick={() => {
                soundEngine.playTap();
                setShowCodexModal(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#14120f] border border-[#2b261f] hover:border-[#d4af37]/50 text-[#ebe4d5] font-bold text-xs tracking-wide uppercase flex items-center justify-between active:scale-[0.98] transition-all"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Museum Codex</span>
              </span>
              <span className="text-[10px] font-mono text-[#e5c470] font-bold">
                {codexDiscoveredCount} / {totalArtifactsCount} Cataloged
              </span>
            </button>
          </div>

          {/* Stats Bar */}
          <div className="mt-4 grid grid-cols-3 gap-2 w-full text-center">
            <div className="p-2 rounded-lg bg-[#14120f] border border-[#26221c]">
              <div className="text-[10px] text-[#8f8678] font-mono">HIGH SCORE</div>
              <div className="text-sm font-black text-[#f5f0e6]">{stats.highScore.toLocaleString()}</div>
            </div>
            <div className="p-2 rounded-lg bg-[#14120f] border border-[#26221c]">
              <div className="text-[10px] text-[#8f8678] font-mono">APPRAISALS</div>
              <div className="text-sm font-black text-[#f5f0e6]">{stats.gamesPlayed}</div>
            </div>
            <div className="p-2 rounded-lg bg-[#14120f] border border-[#26221c]">
              <div className="text-[10px] text-[#8f8678] font-mono">STREAK</div>
              <div className="text-sm font-black text-[#e5c470]">{stats.currentStreak} 🔥</div>
            </div>
          </div>
        </div>

        <AdBanner game="relic" onSelectGame={onSelectGame} />

        {/* Below-the-Fold Editorial & SEO Section */}
        <section
          aria-label="About RELIC"
          className="w-full mt-4 pt-3 border-t border-[#26221c] text-left"
        >
          <details className="group rounded-xl bg-[#14120f] border border-[#26221c] px-3 py-2.5 text-xs text-[#a89f91]">
            <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] font-mono font-bold text-[#d6cec0] uppercase tracking-wider">
              <span>About RELIC &amp; How to Play</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#d4af37] transition-transform group-open:rotate-90" />
            </summary>
            <div className="mt-2.5 space-y-2 text-[11px] leading-relaxed text-[#a89f91]">
              <p>
                <strong className="text-[#f5f0e6]">RELIC</strong> is a free daily archaeology and ancient history guessing game featuring {totalArtifactsCount} real public-domain museum artifacts spanning 3000 BCE to 1900 CE across every major world civilization.
              </p>
              <p>
                Each daily puzzle presents 5 curated treasures from distinct world regions with observable physical lab notes (classification, dimensions, and material) without giving away the culture or country. Drop a pin on the interactive atlas, dial in the creation year on the chronological scrubber, and earn up to 5,000 points per artifact (including a +1,000 Master Appraisal Bonus for nailing both place and era).
              </p>
              <p>
                Play the untimed <strong className="text-[#f5f0e6]">Daily Puzzle</strong> to build your streak and catalog all {totalArtifactsCount} artifacts into your <strong className="text-[#f5f0e6]">Museum Codex</strong>, test your speed in 45-second <strong className="text-[#f5f0e6]">Timed Appraisal</strong>, or challenge friends to beat your score on the exact same 5 artifacts.
              </p>
            </div>
          </details>
        </section>

        {sharedModals}
      </GameContainer>
    );
  }

  // ----------------------------------------------------
  // SCREEN 2: GAME OVER / APPRAISAL SUMMARY
  // ----------------------------------------------------
  if (mode === 'game_over') {
    const rank = getRank(totalScore);
    const beatChallenger =
      challengeData && typeof challengeData.challengerScore === 'number'
        ? totalScore > challengeData.challengerScore
        : null;

    const runLabel =
      runMeta.originMode === 'blitz'
        ? 'Timed Appraisal (45s)'
        : runMeta.originMode === 'archive'
        ? `Archive • ${runMeta.dateKey}`
        : `Daily #${runMeta.puzzleNum || todayPuzzleNum}`;

    return (
      <GameContainer
        title="RELIC"
        subtitle="Appraisal Summary"
        onHome={onHome}
        streak={stats.currentStreak}
        showConfetti={showConfetti}
        desktopRailGame={isStandalone ? null : 'relic'}
        theme="obsidian"
        className="bg-[#0c0b0a] text-[#f5f0e6] select-none"
      >
        <div className="flex-1 flex flex-col justify-center items-center text-center px-2 py-3">
          <div className="flex items-center gap-1.5 flex-wrap justify-center mb-2">
            <div
              className={`px-3 py-1 rounded-full bg-[#161411] border ${rank.border} text-xs font-mono font-bold ${rank.color} uppercase`}
            >
              {rank.tier}-Rank • {rank.title}
            </div>
          </div>

          <h2 className="text-3xl font-black text-[#f5f0e6] tracking-tight mb-0.5">
            {totalScore.toLocaleString()}{' '}
            <span className="text-xs text-[#a89f91]">/ {MAX_GAME_SCORE.toLocaleString()} PTS</span>
          </h2>
          <p className="text-[11px] text-[#a89f91] font-mono mb-3">
            {runLabel} • {formatClock(totalElapsedSecRef.current)}
          </p>

          {challengeData && (
            <div
              className={`w-full mb-3 p-2.5 rounded-xl border text-xs font-mono font-bold ${
                beatChallenger
                  ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-300'
                  : 'bg-[#d4af37]/10 border-[#d4af37]/40 text-[#f0d07a]'
              }`}
            >
              {beatChallenger
                ? `🏆 You beat the challenger (${challengeData.challengerScore.toLocaleString()} pts)!`
                : `⚔️ Challenger scored ${challengeData.challengerScore.toLocaleString()} pts. Close call!`}
            </div>
          )}

          {/* Artifact Appraisal Cards */}
          <div className="w-full space-y-2 mb-4">
            {history.map((h, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-[#161411] border border-[#2b261f] flex items-center justify-between text-left gap-2"
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="flex flex-col text-xs leading-none gap-0.5 shrink-0 font-mono">
                    <span title="Origin Accuracy">📍{h.result.geoEmoji || h.result.emoji}</span>
                    <span title="Era Accuracy">⏳{h.result.chronoEmoji || h.result.emoji}</span>
                  </div>
                  <div className="truncate">
                    <div className="text-xs font-bold text-[#f5f0e6] truncate flex items-center gap-1.5">
                      <span className="truncate">{h.relic.name}</span>
                      {h.result.isNewDiscovery && (
                        <span className="shrink-0 px-1 py-0.2 rounded bg-emerald-500/15 border border-emerald-400/40 text-[8px] font-mono font-bold text-emerald-300 uppercase">
                          NEW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#a89f91] font-mono truncate">
                      {formatYear(h.relic.exactYear)} •{' '}
                      {h.result.distanceKm !== null
                        ? `${Math.round(h.result.distanceKm).toLocaleString()} km`
                        : 'No pin'}
                      {h.result.yearError !== null ? ` • ±${h.result.yearError} yrs` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-xs font-mono font-black text-[#e5c470]">
                    +{h.result.totalRoundScore.toLocaleString()}
                  </div>
                  {h.result.hasResonanceBonus && (
                    <div className="text-[9px] font-mono text-[#d4af37] font-bold">MASTER</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {runMeta.originMode === 'daily' && (
            <div className="mb-3 text-[11px] font-mono text-[#a89f91]">
              Next Daily Puzzle in{' '}
              <span className="text-[#e5c470] font-bold">{nextDailyCountdown}</span> UTC
            </div>
          )}

          {runMeta.originMode === 'daily' && (
            <DailyPercentileChart
              game="relic"
              score={totalScore}
              maxScore={MAX_GAME_SCORE}
              dateKey={runMeta.dateKey}
              isDaily={true}
              accentColor="#d4af37"
              className="mb-3"
            />
          )}

          {/* Action Buttons */}
          <div className="w-full space-y-2">
            <button
              onClick={handleShare}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] font-black text-xs tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(212,175,55,0.22)] active:scale-[0.98] transition-all"
            >
              <Share2 className="w-4 h-4" />
              <span>Share Appraisal Card</span>
            </button>

            <button
              onClick={handleCreateChallenge}
              className="w-full py-2.5 px-4 rounded-xl bg-[#171512] border border-[#302a21] hover:border-[#d4af37]/60 text-[#ebe4d5] font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <Swords className="w-4 h-4 text-[#d4af37]" />
              <span>Challenge a Friend (Same 5 Relics)</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={handleLaunchTimed}
                className="py-2.5 px-2 rounded-xl bg-[#14120f] border border-[#2b261f] hover:border-[#d4af37]/50 text-[#ebe4d5] font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <Zap className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                <span>Timed</span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowArchivePicker(true);
                }}
                className="py-2.5 px-2 rounded-xl bg-[#14120f] border border-[#2b261f] hover:border-[#d4af37]/50 text-[#ebe4d5] font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <History className="w-3.5 h-3.5 text-[#e5c470] shrink-0" />
                <span>Archive</span>
              </button>

              <button
                onClick={() => {
                  soundEngine.playTap();
                  setShowCodexModal(true);
                }}
                className="py-2.5 px-2 rounded-xl bg-[#14120f] border border-[#2b261f] hover:border-[#d4af37]/50 text-[#ebe4d5] font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                <span>{codexDiscoveredCount}/{totalArtifactsCount}</span>
              </button>
            </div>
          </div>

          {copyFeedback && (
            <div className="mt-3 text-xs font-mono text-[#e5c470] animate-bounce">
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
  // SCREEN 3: ACTIVE GAMEPLAY (OBSIDIAN MUSEUM ARCHIVE)
  // ----------------------------------------------------
  if (!activeRelic) return null;

  const targetCoords = isLocked
    ? { lat: activeRelic.coordinates.lat, lng: activeRelic.coordinates.lng, label: activeRelic.region }
    : null;

  const timerColor =
    timeLeft <= 5
      ? 'text-rose-400 border-rose-500/50 bg-rose-950/40 animate-pulse'
      : timeLeft <= 15
      ? 'text-amber-300 border-amber-500/45 bg-amber-950/35'
      : 'text-[#e5c470] border-[#d4af37]/40 bg-[#d4af37]/10';

  const timerProgress = (timeLeft / TIMED_ROUND_SECONDS) * 100;
  const romanNum = ROMAN_NUMERALS[currentIndex] || String(currentIndex + 1);

  const isReadyToLock = Boolean(userPin && selectedYear !== null);
  const lockInCtaText = !userPin && selectedYear === null
    ? 'Drop Origin Pin & Date Era'
    : !userPin
    ? 'Drop Origin Pin on Atlas'
    : selectedYear === null
    ? 'Dial Era Below'
    : 'Submit Appraisal';

  return (
    <GameContainer
      title="RELIC"
      subtitle={`Artifact ${romanNum} of ${ROMAN_NUMERALS[ROUNDS_PER_GAME - 1]} • ${totalScore.toLocaleString()} PTS`}
      streak={stats.currentStreak}
      onHome={onHome}
      showConfetti={showConfetti}
      desktopRailGame={isStandalone ? null : 'relic'}
      theme="obsidian"
      className="bg-[#0c0b0a] text-[#f5f0e6] select-none"
      viewboxClassName="px-2 py-1 pb-2"
    >
      {/* Challenge Target Pill */}
      {challengeData && (
        <div className="w-full px-1 mb-1 flex items-center justify-between text-[10px] font-mono bg-[#d4af37]/10 border border-[#d4af37]/35 rounded-lg py-1 px-2.5 text-[#f0d07a]">
          <span className="flex items-center gap-1 font-bold">
            <Swords className="w-3 h-3 text-[#d4af37]" />
            CHALLENGE MODE
          </span>
          <span>Target: {challengeData.challengerScore.toLocaleString()} pts</span>
        </div>
      )}

      {/* 1. Status Header: Countdown in Timed Appraisal, Calm Elapsed Clock in Daily/Archive */}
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
              <div className="text-[10px] font-mono font-bold text-[#e5c470] uppercase">
                TIMED APPRAISAL • {timerProgress.toFixed(0)}%
              </div>
            </>
          ) : (
            <>
              <div className="px-2 py-0.5 rounded-full border border-[#d4af37]/35 bg-[#d4af37]/10 text-[10px] font-mono font-bold text-[#e5c470] uppercase">
                {runMeta.originMode === 'archive'
                  ? `ARCHIVE • ${runMeta.dateKey}`
                  : `DAILY #${runMeta.puzzleNum || todayPuzzleNum} • UNTIMED`}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-mono font-bold text-[#c9bfb0]">
                <Clock className="w-3 h-3 text-[#d4af37]" />
                <span>{formatClock(elapsedSec)}</span>
              </div>
            </>
          )}
        </div>

        {runMeta.isTimed && (
          <div className="w-full h-1 bg-[#1c1915] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ${
                timeLeft <= 5 ? 'bg-rose-500' : timeLeft <= 15 ? 'bg-amber-400' : 'bg-[#d4af37]'
              }`}
              style={{ width: `${timerProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* Main Play Field */}
      <div className="relative flex-1 w-full flex flex-col min-h-0">
        {/* 2. TOP: Matted Artifact Viewer & Observable Lab Notes */}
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
            className="relative w-full h-36 rounded-xl overflow-hidden border border-[#d4af37]/40 bg-[#080706] flex items-center justify-center group shadow-[0_6px_22px_rgba(0,0,0,0.65)] cursor-pointer active:scale-[0.99] transition-transform"
            title="Tap to Inspect High-Resolution Artifact"
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#0c0b0a]/85 via-transparent to-[#0c0b0a]/35 pointer-events-none z-10" />

            {!artifactImgLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#12100d] z-0">
                <div className="w-7 h-7 rounded-full border-2 border-[#d4af37]/30 border-t-[#d4af37] animate-spin" />
              </div>
            )}

            <img
              src={resolveRelicImageUrl(activeRelic)}
              alt={isLocked ? activeRelic.name : `Unidentified ${activeRelic.objectType}`}
              onLoad={() => setArtifactImgLoaded(true)}
              className={`w-full h-full object-contain bg-[#080706] group-hover:scale-105 transition-all duration-300 ${
                artifactImgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              loading="eager"
              referrerPolicy="no-referrer"
            />

            {/* Top Overlay: Artifact Plate Tag (pre-lock) or Culture (post-lock) + Zoom */}
            <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-2 z-20 pointer-events-none">
              <span className="px-2 py-0.5 rounded bg-[#0c0b0a]/88 border border-[#d4af37]/45 text-[9px] font-mono font-bold text-[#e5c470] uppercase tracking-wider backdrop-blur max-w-[72%] leading-tight line-clamp-2 text-left">
                {isLocked ? activeRelic.culture : `ARTIFACT ${romanNum} • ${activeRelic.objectType}`}
              </span>

              <div className="p-1 px-1.5 rounded bg-[#0c0b0a]/88 border border-[#3a342a] text-[#e8e0d2] group-hover:text-[#e5c470] group-hover:border-[#d4af37]/60 backdrop-blur flex items-center gap-1 text-[9px] font-mono transition-colors">
                <Maximize2 className="w-3 h-3" />
                <span>ZOOM</span>
              </div>
            </div>

            {isLocked && (
              <div className="absolute bottom-2 left-2 right-2 z-20 pointer-events-none">
                <h3 className="text-xs font-extrabold text-[#f5f0e6] truncate drop-shadow-md">
                  {activeRelic.name}
                </h3>
              </div>
            )}
          </div>

          {/* Observable Physical Lab Notes (Visible Pre-Lock-In) */}
          {!isLocked && (
            <div className="rounded-xl bg-[#161411] border border-[#2b261f] px-2.5 py-2 space-y-1.5">
              <div className="flex items-center gap-1.5 min-w-0 text-[10px] font-mono text-[#d6cec0]">
                <Ruler className="w-3 h-3 text-[#d4af37] shrink-0" />
                <span className="truncate font-semibold text-[#f5f0e6]">{activeRelic.dimensions}</span>
              </div>

              <div className="flex items-start gap-1.5 text-[10px] font-mono text-[#d6cec0] leading-snug">
                <Layers className="w-3 h-3 text-[#d4af37] shrink-0 mt-0.5" />
                <span className="line-clamp-2">{activeRelic.labMaterial}</span>
              </div>
            </div>
          )}
        </div>

        {/* 3. MIDDLE: Interactive Warm Obsidian Atlas */}
        <div className="flex-1 w-full relative px-1 py-0.5 flex flex-col min-h-[155px] z-0">
          <div className="relative w-full h-full rounded-xl overflow-hidden">
            <RelicLeafletMap
              targetCoords={targetCoords}
              userPin={userPin}
              onPinChange={handlePinChange}
              isLocked={isLocked}
              className="w-full h-full"
            />
          </div>
        </div>

        {/* 4. BOTTOM: Timeline Scrubber & Submit Appraisal OR Reveal Card */}
        <div className="w-full flex-shrink-0 pt-2 pb-1 px-1 bg-[#0c0b0a]/95 z-20">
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
                    ? 'bg-[#171512] text-[#6e6659] border border-[#2b261f] cursor-not-allowed'
                    : 'bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] shadow-[0_8px_22px_rgba(212,175,55,0.28)] active:scale-[0.98]'
                }`}
              >
                <span>{lockInCtaText}</span>
              </button>
            </div>
          ) : (
            /* Locked-In Museum Reveal Card */
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-[#161411] border border-[#d4af37]/40 text-left">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-bold text-[#f5f0e6] truncate">
                      {activeRelic.name}
                    </span>
                    {roundResult.isNewDiscovery && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/45 text-[8px] font-mono font-bold text-emerald-300 uppercase">
                        New to Codex
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono font-black text-[#e5c470] shrink-0">
                    +{roundResult.totalRoundScore.toLocaleString()} PTS
                  </span>
                </div>

                {roundResult.timeExpired && (
                  <div className="mb-1.5 text-[10px] font-mono text-rose-400 font-bold">
                    ⏱ Time expired (50% score penalty applied)
                  </div>
                )}

                {/* Dual-Axis Accuracy Breakdown */}
                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-[#d6cec0]">
                  <div className="p-1.5 rounded-lg bg-[#0f0e0c] border border-[#26221c]">
                    <div className="text-[#a89f91]">📍 {roundResult.geoEmoji} Origin</div>
                    <div className="text-[#f5f0e6] font-bold">
                      {roundResult.distanceKm !== null
                        ? `${Math.round(roundResult.distanceKm).toLocaleString()} km`
                        : 'No Pin'}
                    </div>
                    <div className="text-[#e5c470]">
                      +{roundResult.geoScore.toLocaleString()} / {MAX_AXIS_SCORE.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-[#0f0e0c] border border-[#26221c]">
                    <div className="text-[#a89f91]">⏳ {roundResult.chronoEmoji} Era</div>
                    <div className="text-[#f5f0e6] font-bold">{formatYear(activeRelic.exactYear)}</div>
                    <div className="text-[#e5c470]">
                      {roundResult.yearError !== null ? `±${roundResult.yearError} yrs • ` : ''}+
                      {roundResult.chronoScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Master Appraisal Bonus Banner */}
                {roundResult.hasResonanceBonus && (
                  <div className="mt-2 py-1 px-2 rounded-lg bg-gradient-to-r from-[#d4af37]/20 to-[#b88928]/15 border border-[#d4af37]/55 flex items-center justify-between text-[#f0d07a] text-[11px] font-mono font-bold">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>MASTER APPRAISAL BONUS</span>
                    </div>
                    <span>+{roundResult.resonanceBonusPts.toLocaleString()} PTS</span>
                  </div>
                )}

                {/* Curator's Note */}
                <div className="mt-2 p-2 rounded-lg bg-[#0f0e0c] border border-[#26221c] text-[10px] text-[#d6cec0] leading-snug">
                  <span className="text-[#e5c470] font-mono font-bold">CURATOR&apos;S NOTE: </span>
                  {activeRelic.historicalProvenanceFact}
                </div>
              </div>

              <button
                onClick={handleNextArtifact}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] font-black text-xs tracking-wider uppercase flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(212,175,55,0.22)] active:scale-[0.98] transition-all"
              >
                <span>
                  {currentIndex + 1 < ROUNDS_PER_GAME
                    ? `Next Artifact (${currentIndex + 2}/${ROUNDS_PER_GAME})`
                    : 'View Appraisal Summary'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* 5. TAP-TO-ZOOM INSPECT MODAL (Never auto-opens; spoiler-free before Lock-In) */}
        {inspectModalOpen && activeRelic && (
          <div className="absolute inset-0 z-40 bg-[#0c0b0a]/96 backdrop-blur-md flex flex-col p-3 rounded-xl border border-[#d4af37]/30 animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#2b261f] flex-shrink-0">
              <div className="min-w-0 pr-2">
                <h4
                  className="text-sm font-extrabold text-[#f5f0e6] uppercase tracking-wide truncate"
                  style={{ fontFamily: "'Cinzel', Georgia, serif" }}
                >
                  {isLocked ? activeRelic.name : `Artifact ${romanNum} Inspection`}
                </h4>
                <p className="text-[10px] text-[#e5c470] font-mono truncate">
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
                className="p-1.5 rounded-lg bg-[#171512] border border-[#302a21] text-[#a89f91] hover:text-[#f5f0e6] shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2.5 flex flex-col items-center min-h-0">
              <div className="w-full max-h-[42vh] rounded-xl overflow-hidden border border-[#d4af37]/35 bg-[#080706] flex items-center justify-center mb-3 flex-shrink-0 p-1">
                <img
                  src={resolveRelicImageUrl(activeRelic)}
                  alt={isLocked ? activeRelic.name : activeRelic.objectType}
                  className="w-full h-auto max-h-[40vh] object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              {!isLocked ? (
                <div className="w-full space-y-2 text-xs leading-relaxed text-[#d6cec0] text-left">
                  <div className="p-2.5 rounded-xl bg-[#161411] border border-[#2b261f] space-y-1.5 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                      <span className="text-[#a89f91]">TYPE:</span>
                      <span className="text-[#f5f0e6] font-bold">{activeRelic.objectType}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                      <span className="text-[#a89f91]">DIMENSIONS:</span>
                      <span className="text-[#f5f0e6] font-bold">{activeRelic.dimensions}</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#d4af37] shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[#a89f91]">MATERIAL: </span>
                        <span className="text-[#f5f0e6]">{activeRelic.labMaterial}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full space-y-2.5 text-xs leading-relaxed text-[#d6cec0] text-left">
                  <div className="p-2.5 rounded-xl bg-[#161411] border border-[#2b261f]">
                    <span className="text-[10px] font-mono text-[#e5c470] font-bold block mb-1">
                      ORIGIN &amp; CURATOR&apos;S NOTE:
                    </span>
                    <p className="text-[#f5f0e6] font-semibold mb-1">{activeRelic.region}</p>
                    <p className="text-[#d6cec0]">{activeRelic.historicalProvenanceFact}</p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#161411] border border-[#2b261f] font-mono text-[11px] space-y-1">
                    <span className="text-[10px] text-[#a89f91] font-bold block">
                      ARCHIVAL SPECIFICATIONS:
                    </span>
                    <div><span className="text-[#857c6f]">Dimensions:</span> <span className="text-[#f5f0e6]">{activeRelic.dimensions}</span></div>
                    <div><span className="text-[#857c6f]">Medium:</span> <span className="text-[#d6cec0]">{activeRelic.material}</span></div>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                soundEngine.playTap();
                setInspectModalOpen(false);
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b88928] hover:brightness-105 text-[#120f09] font-black text-xs uppercase tracking-wider shadow-[0_6px_18px_rgba(212,175,55,0.22)] active:scale-[0.98] transition-all"
            >
              Return to Atlas
            </button>
          </div>
        )}
      </div>

      {sharedModals}
    </GameContainer>
  );
}
