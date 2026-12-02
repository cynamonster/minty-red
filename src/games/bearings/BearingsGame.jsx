import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ROUNDS_PER_DAILY,
  DAILY_MAX_SCORE,
  getDailyWaypoints,
  getRandomWaypoint,
  getBearingsPuzzleNumber,
  calculateBearingDelta,
  calculateBearingScore,
  getAccuracyTimeDelta,
  formatDegrees,
  getCompassHeading,
} from './datasets/waypoints';
import { CompassDial } from './components/CompassDial';
import { GeodesicRevealCard } from './components/GeodesicRevealCard';
import { GameContainer } from '../../shared/components/GameContainer';
import { AdBanner } from '../../shared/components/AdBanner';
import { NextGameDrawer } from '../../shared/components/NextGameDrawer';
import { GameArchivePicker } from '../../shared/components/GameArchivePicker';
import { soundEngine } from '../../shared/audio/soundEngine';
import {
  getTodayKey,
  getDailySeed,
  saveGameScore,
  getGameStats,
  canPlayInfiniteMode,
  incrementDailyInfinitePlays,
  grantRewardedInfinitePlay,
  saveArchiveScore,
} from '../../shared/storage/playerStorage';
import { useArcadePass } from '../../shared/context/ArcadePassContext';
import { isDevSite } from '../../shared/utils/environment';
import {
  isH5AdsEnabled,
  showRewardedAd,
  showInterstitialAd,
  evaluateWarpCheckpointEligibility,
} from '../../shared/ads/h5AdsService';
import {
  trackEvent,
  trackGameStart,
  trackMonetizationEvent,
} from '../../shared/analytics/analyticsService';
import {
  shareResult,
  copyShareText,
  downloadScoreBadge,
} from '../../shared/share/shareService';
import {
  encodeChallenge,
  decodeChallenge,
} from '../../shared/challenge/challengeCodec';
import {
  Compass,
  RotateCcw,
  Share2,
  Swords,
  Calendar,
  Flame,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  Trophy,
  ArrowRight,
  Plane,
  Clock,
  Info,
  Download,
  Play,
  Crown,
  X,
  Users,
} from 'lucide-react';

const BLITZ_START_TIME = 45;
const DAILY_RESULT_STORAGE_KEY = 'minty_bearings_daily_result_v1';
const CAREER_ACCURACY_STORAGE_KEY = 'minty_bearings_career_v1';

function loadSavedDailyResult() {
  try {
    const raw = localStorage.getItem(DAILY_RESULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.dateKey === getTodayKey()) return parsed;
    return null;
  } catch {
    return null;
  }
}

function persistDailyResult(record) {
  try {
    localStorage.setItem(DAILY_RESULT_STORAGE_KEY, JSON.stringify(record));
  } catch {}
}

function loadCareerAccuracy() {
  try {
    const raw = localStorage.getItem(CAREER_ACCURACY_STORAGE_KEY);
    if (!raw) return { totalRounds: 0, totalDelta: 0 };
    const parsed = JSON.parse(raw);
    return {
      totalRounds: Number(parsed?.totalRounds) || 0,
      totalDelta: Number(parsed?.totalDelta) || 0,
    };
  } catch {
    return { totalRounds: 0, totalDelta: 0 };
  }
}

function recordCareerAccuracy(deltas) {
  if (!Array.isArray(deltas) || deltas.length === 0) return loadCareerAccuracy();
  const prev = loadCareerAccuracy();
  const sum = deltas.reduce((acc, d) => acc + (Number(d) || 0), 0);
  const next = {
    totalRounds: prev.totalRounds + deltas.length,
    totalDelta: Math.round((prev.totalDelta + sum) * 10) / 10,
  };
  try {
    localStorage.setItem(CAREER_ACCURACY_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

function getNextDailyCountdown() {
  const now = new Date();
  const nextUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const remainingSec = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000));
  const h = String(Math.floor(remainingSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
  const s = String(remainingSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function getRoundEmoji(record) {
  if (record.waypoint?.isBossArc && record.delta <= 15) return '🌐';
  if (record.delta <= 1.5) return '🎯';
  if (record.delta <= 12) return '🟩';
  if (record.delta <= 25) return '🟨';
  if (record.delta <= 45) return '🟧';
  return '🟥';
}

// Custom 1200x630 Swiss-instrument Bearings visual score card PNG
function generateBearingsScoreCard({
  puzzleNumber,
  mode,
  totalScore,
  avgError,
  history,
  streak,
  percentile,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#0b0c0e';
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle radar grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1200; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }
  for (let y = 0; y < 630; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }

  // Border
  ctx.strokeStyle = 'rgba(255, 87, 34, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 1196, 626);

  // Right decorative compass reticle
  const rcx = 955;
  const rcy = 335;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 87, 34, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(rcx, rcy, 165, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(rcx, rcy, 122, 0, Math.PI * 2);
  ctx.stroke();

  // Compass ticks
  for (let d = 0; d < 360; d += 15) {
    const rad = (d * Math.PI) / 180;
    const isCard = d % 90 === 0;
    const r1 = 160;
    const r2 = isCard ? 136 : 148;
    ctx.beginPath();
    ctx.moveTo(rcx + r1 * Math.sin(rad), rcy - r1 * Math.cos(rad));
    ctx.lineTo(rcx + r2 * Math.sin(rad), rcy - r2 * Math.cos(rad));
    ctx.strokeStyle = isCard ? '#ff5722' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isCard ? 4 : 2;
    ctx.stroke();
  }

  // Plot actual round accuracy vectors on compass rose
  (history || []).slice(0, 8).forEach((h, idx) => {
    const rad = ((h.target || 0) * Math.PI) / 180;
    const len = 115 - idx * 6;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(rcx + len * Math.sin(rad), rcy - len * Math.cos(rad));
    ctx.strokeStyle =
      h.delta <= 5 ? '#10b981' : h.delta <= 15 ? '#ff5722' : h.delta <= 35 ? '#f59e0b' : '#f43f5e';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  });

  ctx.beginPath();
  ctx.arc(rcx, rcy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5722';
  ctx.fill();
  ctx.restore();

  // Top Header Bar
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('MINTY.RED/BEARINGS', 72, 78);

  const badgeRight =
    mode === 'daily'
      ? `DAILY #${puzzleNumber}  //  5 ARCS`
      : mode === 'blitz'
      ? 'TIME CHALLENGE  //  45s BLITZ'
      : '1V1 CALIBRATION MATCH';
  ctx.font = '700 18px monospace';
  ctx.fillStyle = '#ff5722';
  ctx.textAlign = 'right';
  ctx.fillText(badgeRight, 1128, 78);
  ctx.textAlign = 'left';

  // Top Divider
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 108);
  ctx.lineTo(1128, 108);
  ctx.stroke();

  // Brand Title
  ctx.fillStyle = '#ff5722';
  ctx.font = '700 16px monospace';
  ctx.fillText('// SPHERICAL GEODESIC CALIBRATION', 72, 168);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 76px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('BEARINGS°', 72, 248);

  // Score
  const scoreText =
    mode === 'daily' || mode === 'challenge'
      ? `${totalScore.toLocaleString()} / ${DAILY_MAX_SCORE.toLocaleString()}`
      : `${totalScore.toLocaleString()} PTS`;
  ctx.fillStyle = '#ff5722';
  ctx.font = '900 60px monospace';
  ctx.fillText(scoreText, 72, 345);

  // Sub-metrics
  const metaParts = [`Avg Deviation: ±${avgError}°`];
  if (percentile !== null && percentile !== undefined) {
    metaParts.push(`Top ${Math.max(1, 100 - percentile)}% Globally`);
  }
  if (streak > 1 && mode === 'daily') {
    metaParts.push(`${streak}-Day Streak`);
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(metaParts.join('  •  '), 72, 405);

  // Arc precision strip
  if (history && history.length > 0) {
    ctx.font = '42px sans-serif';
    const grid = history.slice(0, 10).map(getRoundEmoji).join(' ');
    ctx.fillText(grid, 72, 488);
  }

  // Footer CTA
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px monospace';
  ctx.fillText('Beat the flat-map illusion daily at minty.red/bearings', 72, 568);

  return canvas.toDataURL('image/png');
}

export function BearingsGame({ onHome, onSelectGame, challengeCode, isStandalone = false }) {
  const [mode, setMode] = useState('menu'); // 'menu' | 'daily' | 'blitz' | 'challenge'
  const { isPassHolder, openPassModal } = useArcadePass();
  const isDev = isDevSite();

  // Detect standalone or itch.io host
  const isItchHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('itch') ||
      window.location.hostname.includes('hwcdn.net') ||
      window.location.protocol === 'file:');
  const isUnlimitedMode = isStandalone || isItchHost;

  const [showArchive, setShowArchive] = useState(false);
  const [showBlitzGateModal, setShowBlitzGateModal] = useState(false);
  const [activeDateKey, setActiveDateKey] = useState(null);
  const [savedTodayRecord, setSavedTodayRecord] = useState(() => loadSavedDailyResult());
  const [careerAccuracy, setCareerAccuracy] = useState(() => loadCareerAccuracy());
  const [nextDailyCountdown, setNextDailyCountdown] = useState(() => getNextDailyCountdown());
  const [dailyGlobalStats, setDailyGlobalStats] = useState(null);

  const [stats, setStats] = useState(() => {
    const raw = getGameStats('bearings');
    const legacy = getGameStats('bearinglock');
    return raw && raw.gamesPlayed > 0 ? raw : legacy || raw;
  });
  const [challengeData, setChallengeData] = useState(null);

  // Active game session state
  const [waypointsDeck, setWaypointsDeck] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentGuess, setCurrentGuess] = useState(0); // 0° to 359°
  const [isLocked, setIsLocked] = useState(false);
  const [roundResult, setRoundResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [totalScore, setTotalScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [bullseyeCount, setBullseyeCount] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(null);

  // Blitz mode timer & penalty-expiry grace state
  const [blitzTimeRemaining, setBlitzTimeRemaining] = useState(BLITZ_START_TIME);
  const [blitzBonusNotice, setBlitzBonusNotice] = useState(null);
  const [blitzExpiredOnLock, setBlitzExpiredOnLock] = useState(false);
  const blitzTimerRef = useRef(null);
  const recentBlitzCitiesRef = useRef([]);

  // Interstitial scheduler refs for repeat Time Challenge runs (never Daily)
  const blitzRunsCompletedRef = useRef(0);
  const isFirstSessionRef = useRef((stats?.gamesPlayed || 0) === 0);
  const interstitialSchedulerRef = useRef({
    runStartAt: Date.now(),
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });

  const activeSeedRef = useRef(null);
  const gameStartTimeRef = useRef(0);

  const todayKey = getTodayKey();
  const activePuzzleNumber = getBearingsPuzzleNumber(activeDateKey || todayKey);
  const isDailyLockedToday = Boolean(
    stats.todayCompleted && savedTodayRecord && !isDev && !isUnlimitedMode
  );

  // Live UTC countdown timer on Menu and Game Over
  useEffect(() => {
    if (mode !== 'menu' && !gameOver) return;
    const id = setInterval(() => {
      setNextDailyCountdown(getNextDailyCountdown());
    }, 1000);
    return () => clearInterval(id);
  }, [mode, gameOver]);

  // Fetch live global stats if user already completed today's Daily
  useEffect(() => {
    if (!savedTodayRecord || isStandalone) return;
    fetch(
      `/api/bearings/daily-stats?date=${encodeURIComponent(savedTodayRecord.dateKey)}&score=${encodeURIComponent(savedTodayRecord.score || 0)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.live && data.count >= 2) {
          setDailyGlobalStats(data);
        }
      })
      .catch(() => {});
  }, [savedTodayRecord, isStandalone]);

  // Check challenge link
  useEffect(() => {
    if (challengeCode) {
      const decoded = decodeChallenge(challengeCode);
      if (decoded && (decoded.gameSlug === 'bearings' || decoded.gameSlug === 'bearinglock')) {
        setChallengeData(decoded);
        startChallenge(decoded);
      }
    }
  }, [challengeCode]);

  const finishGameRef = useRef(null);
  useEffect(() => {
    finishGameRef.current = finishGame;
  });

  // Handle Blitz countdown (pauses during reveal when isLocked is true)
  useEffect(() => {
    if (mode === 'blitz' && !gameOver && !isLocked) {
      blitzTimerRef.current = setInterval(() => {
        setBlitzTimeRemaining((prev) => {
          const next = Math.max(0, Math.round((prev - 0.1) * 10) / 10);
          if (next <= 0) {
            clearInterval(blitzTimerRef.current);
            finishGameRef.current?.();
            return 0;
          }
          return next;
        });
      }, 100);
    }
    return () => clearInterval(blitzTimerRef.current);
  }, [mode, gameOver, isLocked]);

  // Open today's persisted completed Daily scorecard
  const openCompletedDailyReport = useCallback(() => {
    if (!savedTodayRecord) return;
    soundEngine.playTap();
    setActiveDateKey(null);
    activeSeedRef.current = getDailySeed(savedTodayRecord.dateKey);
    setHistory(savedTodayRecord.history || []);
    setTotalScore(savedTodayRecord.score || 0);
    setBullseyeCount(savedTodayRecord.bullseyeCount || 0);
    setMode('daily');
    setGameOver(true);
    setShowConfetti(false);
  }, [savedTodayRecord]);

  // Start Daily Mode (or specific past Archive date)
  const startDaily = (customDateKey = null) => {
    soundEngine.playTap();
    // P0 guard: strictly accept valid YYYY-MM-DD strings only (never React SyntheticEvents!)
    const validDateKey =
      typeof customDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(customDateKey)
        ? customDateKey
        : null;
    const isArchiveRun = Boolean(validDateKey && validDateKey !== getTodayKey());

    // If today's daily is already completed and locked, show the saved scorecard
    if (!isArchiveRun && isDailyLockedToday) {
      openCompletedDailyReport();
      return;
    }

    const seed = getDailySeed(validDateKey || undefined);
    setActiveDateKey(isArchiveRun ? validDateKey : null);
    activeSeedRef.current = seed;
    const deck = getDailyWaypoints(seed);
    setWaypointsDeck(deck);
    setCurrentIndex(0);
    setCurrentGuess(0);
    setIsLocked(false);
    setRoundResult(null);
    setHistory([]);
    setTotalScore(0);
    setCombo(1);
    setBullseyeCount(0);
    setBlitzExpiredOnLock(false);
    setGameOver(false);
    setShowConfetti(false);
    setDailyGlobalStats(null);
    setMode('daily');
    gameStartTimeRef.current = Date.now();
    trackGameStart('bearings', isArchiveRun ? 'archive' : 'daily');
  };

  // Launch an actual Time Challenge session
  const beginBlitzSession = useCallback(() => {
    setActiveDateKey(null);
    const seed = Date.now();
    activeSeedRef.current = seed;
    const firstWp = getRandomWaypoint();
    recentBlitzCitiesRef.current = [firstWp.origin.id, firstWp.dest.id];
    setWaypointsDeck([firstWp]);
    setCurrentIndex(0);
    setCurrentGuess(0);
    setIsLocked(false);
    setRoundResult(null);
    setHistory([]);
    setTotalScore(0);
    setCombo(1);
    setBullseyeCount(0);
    setBlitzTimeRemaining(BLITZ_START_TIME);
    setBlitzBonusNotice(null);
    setBlitzExpiredOnLock(false);
    setGameOver(false);
    setShowConfetti(false);
    setMode('blitz');
    gameStartTimeRef.current = Date.now();
    trackGameStart('bearings', 'blitz');
  }, []);

  // Start Time Challenge with H5 Rewarded Gate + Hook-Then-Cadence Interstitial
  const startBlitz = useCallback(() => {
    soundEngine.playTap();

    const launchWithOptionalInterstitial = () => {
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
            sectorsCleared: blitzRunsCompletedRef.current * ROUNDS_PER_DAILY,
            attemptsOnClearedSector: 1,
          }
        );
        interstitialSchedulerRef.current = evaluation.nextState;
        if (evaluation.eligible) {
          showInterstitialAd({
            name: 'bearings_blitz_break',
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

    if (!isUnlimitedMode) {
      const check = canPlayInfiniteMode('bearings', isPassHolder);
      if (!check.allowed) {
        if (isH5AdsEnabled({ isPassHolder, isStandalone })) {
          setShowBlitzGateModal(true);
          return;
        }
        openPassModal(
          'plans',
          "You've used today's free Time Challenge run. Unlock unlimited runs, past daily archives & ad-free play with the Arcade Pass."
        );
        return;
      }
      incrementDailyInfinitePlays('bearings');
    }

    launchWithOptionalInterstitial();
  }, [isUnlimitedMode, isPassHolder, isStandalone, openPassModal, beginBlitzSession]);

  const handleWatchAdForBlitz = useCallback(() => {
    setShowBlitzGateModal(false);
    showRewardedAd({
      name: 'bearings_extra_blitz',
      isPassHolder,
      isStandalone,
      onReward: () => {
        grantRewardedInfinitePlay('bearings');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('bearings');
        trackMonetizationEvent('bearings_blitz_rewarded', { source: 'rewarded_ad' });
        beginBlitzSession();
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Time Challenge runs & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  }, [isPassHolder, isStandalone, beginBlitzSession, openPassModal]);

  // Start 1v1 Challenge
  const startChallenge = (decoded) => {
    const seed = decoded.seed;
    setActiveDateKey(null);
    activeSeedRef.current = seed;
    const deck = getDailyWaypoints(seed);
    setWaypointsDeck(deck);
    setCurrentIndex(0);
    setCurrentGuess(0);
    setIsLocked(false);
    setRoundResult(null);
    setHistory([]);
    setTotalScore(0);
    setCombo(1);
    setBullseyeCount(0);
    setBlitzExpiredOnLock(false);
    setGameOver(false);
    setShowConfetti(false);
    setMode('challenge');
    gameStartTimeRef.current = Date.now();
    trackGameStart('bearings', 'challenge');
  };

  const currentWaypoint = waypointsDeck[currentIndex];

  // Handle Lock Bearing Action
  const handleLockBearing = useCallback(() => {
    if (isLocked || !currentWaypoint || gameOver) return;

    setIsLocked(true);

    const target = currentWaypoint.trueBearing;
    const delta = calculateBearingDelta(currentGuess, target);
    const scoreResult = calculateBearingScore(delta);

    // Precision Sound Suite + Mobile Haptic
    if (delta <= 1.5) {
      soundEngine.playTrueMeridianLock();
      setBullseyeCount((prev) => prev + 1);
      try { navigator.vibrate?.([15, 30, 20]); } catch {}
    } else if (delta <= 12) {
      soundEngine.playToleranceLock();
      try { navigator.vibrate?.(12); } catch {}
    } else if (delta <= 45) {
      soundEngine.playTap();
    } else {
      soundEngine.playOutOfBounds();
    }

    // Combo multiplier applies EXCLUSIVELY in Time Challenge (Daily & 1v1 stay clean 0-5,000)
    let newCombo = 1;
    let earnedScore = scoreResult.score;
    if (mode === 'blitz') {
      if (delta <= 12) {
        newCombo = Math.min(3, Math.round((combo + 0.5) * 10) / 10);
      } else {
        newCombo = 1;
      }
      setCombo(newCombo);
      earnedScore = Math.round(scoreResult.score * newCombo);
    }

    setTotalScore((prev) => prev + earnedScore);

    const timeDelta =
      mode === 'blitz' ? (scoreResult.timeDelta ?? getAccuracyTimeDelta(delta)) : undefined;

    const record = {
      waypoint: currentWaypoint,
      guess: currentGuess,
      target,
      delta,
      earnedScore,
      scoreResult,
      combo: newCombo,
      timeDelta,
    };
    setRoundResult(record);
    setHistory((prev) => [...prev, record]);

    try {
      trackEvent('bearings_round_lock', {
        mode,
        round_index: currentIndex + 1,
        route_id: currentWaypoint.id,
        delta_deg: delta,
        score: earnedScore,
        is_boss_arc: Boolean(currentWaypoint.isBossArc),
        mercator_trap_delta: currentWaypoint.mercatorTrapDelta,
      });
      if (currentWaypoint.isBossArc) {
        trackEvent('bearings_mercator_boss_result', {
          route_id: currentWaypoint.id,
          delta_deg: delta,
          beaten: delta <= 15,
        });
      }
    } catch {}

    // Time Challenge accuracy time bonus / penalty (graceful reveal even if penalty hits 0s)
    if (mode === 'blitz' && timeDelta && timeDelta !== 0) {
      setBlitzTimeRemaining((prev) => {
        const updated = Math.max(0, Math.round((prev + timeDelta) * 10) / 10);
        if (updated <= 0) {
          clearInterval(blitzTimerRef.current);
          setBlitzExpiredOnLock(true);
          return 0;
        }
        return updated;
      });

      if (timeDelta > 0) {
        setBlitzBonusNotice({ text: `+${timeDelta}s BONUS!`, type: 'bonus' });
      } else {
        setBlitzBonusNotice({ text: `${timeDelta}s PENALTY!`, type: 'penalty' });
        soundEngine.playWrong();
      }
    }
  }, [isLocked, currentWaypoint, gameOver, currentGuess, combo, mode, currentIndex]);

  // Finish session (accepts optional overrides to avoid stale closures)
  const finishGame = (finalHistory = history, finalScore = totalScore, finalBullseyes = bullseyeCount) => {
    clearInterval(blitzTimerRef.current);
    setBlitzBonusNotice(null);
    setGameOver(true);

    try {
      if (typeof soundEngine.playCelebration === 'function') {
        soundEngine.playCelebration();
      } else if (typeof soundEngine.playBullseye === 'function') {
        soundEngine.playBullseye();
      }
    } catch (e) {
      console.warn('Audio celebration error:', e);
    }
    setShowConfetti(true);

    const correctCount = finalHistory.filter((h) => h.delta <= 15).length;
    const avgErr =
      finalHistory.length > 0
        ? Math.round(
            (finalHistory.reduce((acc, h) => acc + h.delta, 0) / finalHistory.length) * 10
          ) / 10
        : 0;

    // Record career rolling accuracy
    const updatedCareer = recordCareerAccuracy(finalHistory.map((h) => h.delta));
    setCareerAccuracy(updatedCareer);

    if (mode === 'blitz') {
      blitzRunsCompletedRef.current += 1;
    }

    if (activeDateKey) {
      saveArchiveScore('bearings', activeDateKey, finalScore);
    } else {
      const updatedStats = saveGameScore('bearings', finalScore, mode === 'daily', correctCount);
      setStats(updatedStats);

      if (mode === 'daily') {
        const today = getTodayKey();
        const bossEntry = finalHistory.find((h) => h.waypoint?.isBossArc);
        const bossSolved = Boolean(bossEntry && bossEntry.delta <= 15);
        const compactHistory = finalHistory.map((h) => ({
          waypoint: {
            id: h.waypoint.id,
            isBossArc: Boolean(h.waypoint.isBossArc),
            isMercatorTrap: Boolean(h.waypoint.isMercatorTrap),
            mercatorTrapDelta: h.waypoint.mercatorTrapDelta,
            origin: {
              name: h.waypoint.origin.name,
              code: h.waypoint.origin.code,
              flag: h.waypoint.origin.flag,
            },
            dest: {
              name: h.waypoint.dest.name,
              code: h.waypoint.dest.code,
              flag: h.waypoint.dest.flag,
            },
          },
          guess: h.guess,
          target: h.target,
          delta: h.delta,
          earnedScore: h.earnedScore,
        }));

        const dailyRecord = {
          dateKey: today,
          puzzleNumber: getBearingsPuzzleNumber(today),
          score: finalScore,
          avgError: avgErr,
          bullseyeCount: finalBullseyes,
          bossSolved,
          history: compactHistory,
          completedAt: Date.now(),
        };
        persistDailyResult(dailyRecord);
        setSavedTodayRecord(dailyRecord);

        // Submit anonymous daily score to Cloudflare Edge KV for real global percentile
        if (!isStandalone) {
          fetch('/api/bearings/daily-stats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dateKey: today,
              score: finalScore,
              avgError: avgErr,
              bossSolved,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data && data.live && data.count >= 2) {
                setDailyGlobalStats(data);
              }
            })
            .catch(() => {});
        }
      }
    }
  };

  // Advance to next leg
  const handleNextRound = () => {
    soundEngine.playTap();
    setBlitzBonusNotice(null);

    if (mode === 'blitz') {
      if (blitzExpiredOnLock || blitzTimeRemaining <= 0) {
        finishGame(history, totalScore, bullseyeCount);
        return;
      }
      const nextWp = getRandomWaypoint(currentWaypoint?.id, recentBlitzCitiesRef.current);
      recentBlitzCitiesRef.current = [
        ...recentBlitzCitiesRef.current.slice(-6),
        nextWp.origin.id,
        nextWp.dest.id,
      ];
      setWaypointsDeck((prev) => [...prev, nextWp]);
      setCurrentIndex((prev) => prev + 1);
      setCurrentGuess(0);
      setIsLocked(false);
      setRoundResult(null);
      return;
    }

    if (currentIndex + 1 >= ROUNDS_PER_DAILY) {
      finishGame(history, totalScore, bullseyeCount);
    } else {
      setCurrentIndex((prev) => prev + 1);
      setCurrentGuess(0);
      setIsLocked(false);
      setRoundResult(null);
    }
  };

  // Spacebar to lock bearing or proceed
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (mode === 'menu' || gameOver || showBlitzGateModal || showArchive) return;
      if (e.code === 'Space') {
        if (e.repeat) return;
        e.preventDefault();
        if (!isLocked) {
          handleLockBearing();
        } else {
          handleNextRound();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Average degree accuracy for current session
  const averageError =
    history.length > 0
      ? Math.round(
          (history.reduce((acc, h) => acc + h.delta, 0) / history.length) * 10
        ) / 10
      : 0;

  const careerAvgError =
    careerAccuracy.totalRounds > 0
      ? Math.round((careerAccuracy.totalDelta / careerAccuracy.totalRounds) * 10) / 10
      : null;

  // Generate Wordle-style shareable summary
  // Daily shares a clean /bearings link so friends play today's Daily & earn their own streak!
  const handleShare = async () => {
    soundEngine.playTap();
    const emojiGrid = history.map(getRoundEmoji).join(' ');
    const origin =
      typeof window !== 'undefined' && window.location.origin && !isItchHost
        ? window.location.origin
        : 'https://minty.red';
    const seed = activeSeedRef.current || (mode === 'daily' ? getDailySeed() : Date.now());
    const totalTime = Math.max(1, Math.round((Date.now() - gameStartTimeRef.current) / 1000));
    const code = encodeChallenge('bearings', seed, totalScore, totalTime);

    const lines = [];
    if (mode === 'daily') {
      lines.push(`🧭 BEARINGS° #${activePuzzleNumber} // ${totalScore.toLocaleString()}/${DAILY_MAX_SCORE.toLocaleString()}`);
    } else if (mode === 'blitz') {
      lines.push(`🧭 BEARINGS° Time Challenge // ${totalScore.toLocaleString()} pts`);
    } else {
      lines.push(`🧭 BEARINGS° 1v1 Match // ${totalScore.toLocaleString()}/${DAILY_MAX_SCORE.toLocaleString()}`);
    }

    const statLineParts = [`Avg Error: ±${averageError}°`];
    if (mode === 'daily' && dailyGlobalStats?.percentile) {
      statLineParts.push(`Top ${Math.max(1, 100 - dailyGlobalStats.percentile)}%`);
    }
    lines.push(statLineParts.join(' • '));
    if (emojiGrid) lines.push(emojiGrid);

    if (stats.currentStreak > 1 && mode === 'daily' && !activeDateKey) {
      lines.push(`🔥 ${stats.currentStreak} Day Streak`);
    }

    const shareUrl =
      mode === 'daily' && !activeDateKey
        ? `${origin}/bearings`
        : `${origin}/bearings?c=${code}`;
    lines.push(
      mode === 'daily' && !activeDateKey
        ? `Beat the flat-map illusion 👉 ${shareUrl}`
        : `Can you beat my bearings? 👉 ${shareUrl}`
    );

    const text = lines.join('\n');

    const res = await shareResult({
      gameTitle: 'Bearings',
      score: totalScore,
      total: mode === 'blitz' ? totalScore : DAILY_MAX_SCORE,
      timeSeconds: totalTime,
      streak: stats.currentStreak,
      challengeCode: mode === 'daily' && !activeDateKey ? null : code,
      customText: text,
    });

    if (res.success || res.method === 'clipboard') {
      setCopyFeedback('Copied result to clipboard!');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  // Explicit 1v1 Challenge URL (same 5 arcs)
  const handleCreateChallenge = async () => {
    soundEngine.playTap();
    const seed = activeSeedRef.current || getDailySeed();
    const totalTime = Math.max(1, Math.round((Date.now() - gameStartTimeRef.current) / 1000));
    const code = encodeChallenge('bearings', seed, totalScore, totalTime);
    const origin =
      typeof window !== 'undefined' && window.location.origin && !isItchHost
        ? window.location.origin
        : 'https://minty.red';
    const url = `${origin}/bearings?c=${code}`;
    await copyShareText(url);
    setCopyFeedback('Copied 1v1 Challenge link (same 5 arcs)!');
    setTimeout(() => setCopyFeedback(null), 2500);
  };

  // Download visual Bearings compass score card PNG
  const handleDownloadScoreCard = () => {
    soundEngine.playTap();
    try {
      const dataUrl = generateBearingsScoreCard({
        puzzleNumber: activePuzzleNumber,
        mode,
        totalScore,
        avgError: averageError,
        history,
        streak: stats.currentStreak,
        percentile: dailyGlobalStats?.percentile ?? null,
      });
      downloadScoreBadge(dataUrl, `bearings-${mode === 'daily' ? `daily-${activePuzzleNumber}` : mode}.png`);
      trackEvent('bearings_scorecard_download', { mode, score: totalScore });
      setCopyFeedback('Saved score card image!');
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch {
      setCopyFeedback('Could not generate image on this browser.');
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const bossRoundRecord = history.find((h) => h.waypoint?.isBossArc);
  const beatBossArc = Boolean(bossRoundRecord && bossRoundRecord.delta <= 15);

  return (
    <GameContainer
      title="BEARINGS°"
      subtitle="True Spherical Navigation"
      streak={mode === 'blitz' && combo > 1 ? `${combo}x` : stats.currentStreak || 0}
      onHome={onHome}
      showConfetti={showConfetti}
      desktopRailGame={isStandalone ? null : 'bearings'}
      className="bg-[#0b0c0e]"
    >
      {/* ──────────────────────────────────────────────
          SCREEN 1: MENU & MODE SELECT
      ────────────────────────────────────────────── */}
      {mode === 'menu' && (
        <div className="flex-1 py-4 flex flex-col justify-between animate-fadeIn">
          <div>
            {/* Hero Header */}
            <div className="text-center mb-5">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#14151a] border border-orange-500/40 flex items-center justify-center shadow-lg shadow-orange-950/30">
                <Compass className="w-8 h-8 text-[#ff5722] animate-spin-slow" />
              </div>
              <h2 className="text-3xl font-black tracking-tight text-white uppercase font-inter">
                BEARINGS<span className="text-[#ff5722] font-mono ml-0.5">°</span>
              </h2>
              <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest mt-0.5">
                DAILY #{activePuzzleNumber} • GLOBAL NAVIGATION
              </div>
              <p className="text-xs text-slate-300 font-medium tracking-wide mt-1.5">
                Aim the compass on a round Earth, and beat the flat-map illusion
              </p>
            </div>

            {/* Instructions */}
            <div className="p-3.5 mb-3 rounded-2xl bg-[#111216] border border-slate-800/80 text-xs text-slate-300">
              <div className="flex items-center justify-start gap-1.5 font-bold text-orange-400 uppercase tracking-wide mb-1.5 font-mono text-[11px]">
                <Info className="w-3.5 h-3.5" />
                How To Navigate
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Spin the 360° compass from the origin city toward the destination along the shortest <strong className="text-slate-200">3D great-circle route</strong>. Watch out for high-latitude <strong className="text-orange-300">Mercator Traps</strong> on Arc 5!
              </p>
            </div>

            {/* Quick Stats Pill (High Score • Streak • Avg Error) */}
            <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#121316] border border-slate-800 text-center mb-5">
              <div>
                <div className="text-[10px] text-slate-400 font-bold uppercase font-mono">High Score</div>
                <div className="text-base font-black text-white font-mono">
                  {(stats.highScore || 0).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-bold uppercase font-mono">Day Streak</div>
                <div className="text-base font-black text-orange-400 font-mono flex items-center justify-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                  <span>{stats.currentStreak || 0}d</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-bold uppercase font-mono">Avg Error</div>
                <div className="text-base font-black text-emerald-400 font-mono">
                  {careerAvgError !== null ? `±${careerAvgError}°` : '—'}
                </div>
              </div>
            </div>

            {/* Mode Buttons */}
            <div className="flex flex-col gap-3">
              {/* Daily Calibration */}
              <button
                type="button"
                onClick={() => startDaily(null)}
                className={`w-full p-4 rounded-2xl border flex items-center justify-between text-left group transition-all active:scale-[0.99] ${
                  isDailyLockedToday
                    ? 'bg-gradient-to-r from-emerald-500/10 via-[#121316] to-[#121316] border-emerald-500/40 hover:border-emerald-400'
                    : 'bg-gradient-to-r from-orange-500/15 via-[#121316] to-[#121316] border-orange-500/45 hover:border-orange-400'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2.5 rounded-xl border ${
                      isDailyLockedToday
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        : 'bg-orange-500/15 border-orange-500/30 text-orange-400'
                    }`}
                  >
                    {isDailyLockedToday ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Calendar className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-2 font-inter flex-wrap">
                      <span>{isDailyLockedToday ? `Daily #${activePuzzleNumber} Complete` : `Daily Calibration #${activePuzzleNumber}`}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-semibold border ${
                          isDailyLockedToday
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                        }`}
                      >
                        {isDailyLockedToday
                          ? `${(savedTodayRecord?.score || 0).toLocaleString()} / ${DAILY_MAX_SCORE.toLocaleString()}`
                          : '5 ARCS • 5,000 MAX'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {isDailyLockedToday
                        ? `View scorecard & share • Next puzzle in ${nextDailyCountdown} UTC`
                        : '5 paced global corridors ending in a Mercator Trap Boss.'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-orange-400 transition-colors shrink-0" />
              </button>

              {/* Time Challenge */}
              <button
                type="button"
                onClick={startBlitz}
                className="w-full p-4 rounded-2xl bg-gradient-to-r from-slate-800/60 via-[#121316] to-[#121316] border border-slate-700 hover:border-orange-500/40 flex items-center justify-between text-left group transition-all active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-800 border border-slate-700 text-orange-400">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-2 font-inter">
                      <span>Time Challenge</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 font-mono font-semibold border border-orange-500/30">
                        45s • 3x COMBO
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Rapid-fire endless corridors. Pinpoint locks add time &amp; build combo; misses lose time.
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-orange-400 transition-colors shrink-0" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-4 px-1">
              <span className="text-[10px] font-mono text-slate-400 truncate">
                125+ Global Cities • Past Daily Sessions
              </span>
              <button
                type="button"
                onClick={() => setShowArchive(true)}
                className="px-2.5 py-1 rounded-lg bg-[#14151a] border border-slate-800 hover:border-orange-500/40 text-orange-400 text-[10px] font-mono font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm shrink-0 whitespace-nowrap"
              >
                <Calendar className="w-3 h-3 text-orange-400 shrink-0" />
                <span>Daily Archive</span>
              </button>
            </div>
          </div>

          <div className="w-full pt-3">
            <AdBanner game="bearings" onSelectGame={onSelectGame} />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────
          SCREEN 2: ACTIVE NAVIGATION & CALIBRATION
      ────────────────────────────────────────────── */}
      {(mode === 'daily' || mode === 'blitz' || mode === 'challenge') && !gameOver && (
        <div className="flex-1 py-1 flex flex-col justify-between animate-fadeIn">
          {/* Top Mission HUD */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-400">
                {mode === 'blitz' ? (
                  <span
                    className={`flex items-center gap-1.5 font-bold px-2 py-0.5 rounded border transition-colors ${
                      blitzBonusNotice?.type === 'penalty' || blitzTimeRemaining <= 10
                        ? 'text-rose-400 bg-rose-500/10 border-rose-500/40 animate-pulse'
                        : 'text-orange-400 bg-orange-500/10 border-orange-500/30'
                    }`}
                  >
                    <Clock className={`w-3.5 h-3.5 ${isLocked ? 'text-slate-400' : 'animate-pulse'}`} />
                    <span>{Math.ceil(blitzTimeRemaining)}s</span>
                    {isLocked && (
                      <span className="text-[9px] text-slate-400 font-mono uppercase tracking-wider ml-0.5">
                        {blitzExpiredOnLock ? 'TIME UP' : 'PAUSED'}
                      </span>
                    )}
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span>
                      ARC {currentIndex + 1} / {ROUNDS_PER_DAILY}
                    </span>
                    {currentWaypoint?.isBossArc && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        BOSS
                      </span>
                    )}
                  </div>
                )}

                {blitzBonusNotice && (
                  <span
                    className={`text-[10px] font-black ${
                      blitzBonusNotice.type === 'penalty'
                        ? 'text-rose-400 animate-pulse'
                        : 'text-emerald-400 animate-bounce'
                    }`}
                  >
                    {blitzBonusNotice.text}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {mode === 'blitz' && combo > 1 && (
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 border border-orange-500/40 text-xs font-mono font-bold">
                    <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                    <span>{combo}x</span>
                  </div>
                )}
                <div className="text-sm font-mono font-black text-white">
                  {totalScore.toLocaleString()}
                  {mode !== 'blitz' && (
                    <span className="text-[10px] text-slate-500 font-semibold"> / {DAILY_MAX_SCORE.toLocaleString()}</span>
                  )}
                </div>
              </div>
            </div>

            {/* 1v1 Opponent Target Banner */}
            {mode === 'challenge' && challengeData && (
              <div className="mb-2 px-3 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between text-[10px] font-mono text-orange-300">
                <span className="flex items-center gap-1.5 font-bold">
                  <Swords className="w-3.5 h-3.5" />
                  1v1 CHALLENGE TARGET
                </span>
                <span className="font-black text-white">
                  Beat {(challengeData.score || 0).toLocaleString()} pts
                </span>
              </div>
            )}

            {/* Current Waypoint Geodesic Card */}
            {currentWaypoint && (
              <div
                className={`p-3.5 rounded-2xl border shadow-lg relative overflow-hidden mb-2.5 ${
                  currentWaypoint.isBossArc
                    ? 'bg-gradient-to-br from-amber-950/30 via-[#121316] to-[#121316] border-amber-500/45'
                    : 'bg-[#121316] border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2 font-mono">
                  <span
                    className={`flex items-center gap-1 ${
                      currentWaypoint.isBossArc ? 'text-amber-300' : 'text-orange-400'
                    }`}
                  >
                    {currentWaypoint.isBossArc ? (
                      <Sparkles className="w-3.5 h-3.5" />
                    ) : (
                      <Plane className="w-3.5 h-3.5" />
                    )}
                    {currentWaypoint.category}
                  </span>
                  <span>{currentWaypoint.distanceKm.toLocaleString()} KM ARC</span>
                </div>

                {/* Waypoint origin & dest */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold font-mono">Origin</div>
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <span>{currentWaypoint.origin.flag}</span>
                      <span className="truncate">{currentWaypoint.origin.name}</span>
                    </div>
                    <div className="text-[10px] text-orange-400 font-mono font-bold truncate">
                      {currentWaypoint.origin.code} · {currentWaypoint.origin.country}
                    </div>
                  </div>

                  <div className="flex flex-col items-center px-1.5 shrink-0">
                    <ArrowRight className="w-5 h-5 text-orange-400 animate-pulse" />
                    <span className="text-[9px] text-slate-500 font-mono font-semibold">BEARING?</span>
                  </div>

                  <div className="flex-1 min-w-0 text-right">
                    <div className="text-[10px] text-slate-400 uppercase font-semibold font-mono">Destination</div>
                    <div className="text-sm font-black text-white flex items-center justify-end gap-1.5">
                      <span className="truncate">{currentWaypoint.dest.name}</span>
                      <span>{currentWaypoint.dest.flag}</span>
                    </div>
                    <div className="text-[10px] text-sky-400 font-mono font-bold truncate">
                      {currentWaypoint.dest.country} · {currentWaypoint.dest.code}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Tactile Compass Dial + Canvas Geodesic Reveal Card */}
          <div className="my-auto">
            <CompassDial
              currentBearing={currentGuess}
              onChangeBearing={setCurrentGuess}
              targetBearing={isLocked ? currentWaypoint?.trueBearing : null}
              isLocked={isLocked}
              overlaySlot={isLocked ? <GeodesicRevealCard waypoint={currentWaypoint} /> : null}
            />
          </div>

          {/* Action Area: Lock or Next */}
          <div className="w-full mt-2.5">
            {!isLocked ? (
              <button
                type="button"
                onClick={handleLockBearing}
                className="w-full py-3.5 rounded-2xl bg-[#ff5722] hover:bg-orange-600 text-white font-black text-base uppercase tracking-wider shadow-lg shadow-orange-950/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <Compass className="w-5 h-5" />
                <span>Lock Bearing</span>
                <span className="text-xs font-mono font-bold bg-black/20 px-2 py-0.5 rounded">
                  {formatDegrees(currentGuess)}
                </span>
              </button>
            ) : (
              <div className="flex flex-col gap-2 animate-fadeIn">
                {/* Result Pill */}
                {roundResult && (
                  <div className="p-2.5 rounded-2xl bg-[#121316] border border-orange-500/40 flex items-center justify-between">
                    <div>
                      <div className={`text-xs font-black uppercase font-mono flex items-center gap-1.5 ${roundResult.scoreResult.color}`}>
                        <span>{roundResult.scoreResult.badge}</span>
                        {roundResult.waypoint?.isBossArc && roundResult.delta <= 15 && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            BOSS BEATEN 🌐
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        Target: <strong className="text-white">{formatDegrees(roundResult.target)}</strong> ({getCompassHeading(roundResult.target)}) · Error: <strong className="text-orange-400">±{roundResult.delta}°</strong>
                      </div>
                    </div>
                    <div className="text-right shrink-0 pl-2">
                      <div className="text-base font-black font-mono text-white">
                        +{roundResult.earnedScore}
                      </div>
                      {mode === 'blitz' && roundResult.combo > 1 && (
                        <div className="text-[10px] font-bold text-orange-400 font-mono">
                          {roundResult.combo}x COMBO
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Continue Button */}
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="w-full py-3.5 rounded-2xl bg-[#ff5722] hover:bg-orange-600 text-white font-black text-sm uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg shadow-orange-950/30"
                >
                  <span>
                    {mode === 'blitz'
                      ? blitzExpiredOnLock
                        ? 'Time Expired: View Report'
                        : 'Next Corridor'
                      : currentIndex + 1 >= ROUNDS_PER_DAILY
                      ? 'View Calibration Report'
                      : currentIndex + 2 === ROUNDS_PER_DAILY
                      ? 'Final Arc: Mercator Boss'
                      : 'Next Corridor'}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-auto pt-2">
            <AdBanner game="bearings" onSelectGame={onSelectGame} />
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────
          SCREEN 3: EXPEDITION GAME OVER / SUMMARY
      ────────────────────────────────────────────── */}
      {gameOver && (
        <div className="flex-1 py-4 flex flex-col justify-between animate-fadeIn">
          <div>
            {/* Header */}
            <div className="text-center mb-4">
              <div className="w-14 h-14 mx-auto mb-2 rounded-2xl bg-[#14151a] border border-orange-500/30 flex items-center justify-center shadow-lg shadow-orange-950/30">
                <Trophy className="w-7 h-7 text-orange-400" />
              </div>
              <h2 className="text-2xl font-black uppercase text-white tracking-tight font-inter">
                {mode === 'daily'
                  ? `Daily #${activePuzzleNumber} Logged`
                  : mode === 'blitz'
                  ? 'Time Challenge Complete'
                  : '1v1 Calibration Complete'}
              </h2>
              {mode === 'challenge' && challengeData && (
                <div
                  className={`inline-flex items-center gap-1.5 mt-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    totalScore >= (challengeData.score || 0)
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>
                    {totalScore >= (challengeData.score || 0)
                      ? `VICTORY! Beat opponent's ${(challengeData.score || 0).toLocaleString()} pts`
                      : `Opponent scored ${(challengeData.score || 0).toLocaleString()} pts`}
                  </span>
                </div>
              )}
            </div>

            {/* Total Score & Global Percentile Card */}
            <div className="p-4 rounded-2xl bg-[#121316] border border-slate-800 text-center mb-4">
              <div className="text-[11px] text-slate-400 font-bold uppercase tracking-wider mb-1 font-mono">
                Final Score
              </div>
              <div className="text-4xl font-black font-mono text-white tracking-tight">
                {totalScore.toLocaleString()}
                {mode !== 'blitz' && (
                  <span className="text-base text-slate-500 font-bold">
                    {' '}
                    / {DAILY_MAX_SCORE.toLocaleString()}
                  </span>
                )}
              </div>

              {/* Emoji Precision Strip */}
              {history.length > 0 && (
                <div className="mt-2.5 text-lg tracking-widest">
                  {history.slice(0, 12).map(getRoundEmoji).join(' ')}
                </div>
              )}

              {/* Global Percentile Banner (Live from Cloudflare Edge KV) */}
              {mode === 'daily' && dailyGlobalStats && dailyGlobalStats.count >= 2 && (
                <div className="mt-3 px-3 py-2 rounded-xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between text-[11px] font-mono">
                  <span className="flex items-center gap-1.5 text-orange-300 font-bold">
                    <Users className="w-3.5 h-3.5" />
                    Top {Math.max(1, 100 - (dailyGlobalStats.percentile || 50))}% Today
                  </span>
                  <span className="text-slate-400">
                    Global avg: <strong className="text-white">±{dailyGlobalStats.avgError}°</strong> ({dailyGlobalStats.count.toLocaleString()})
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3.5 border-t border-slate-800/80 text-center">
                <div>
                  <div className="text-[9px] text-slate-400 uppercase font-semibold font-mono">Avg Error</div>
                  <div className="text-sm font-black font-mono text-emerald-400">
                    ±{averageError}°
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-400 uppercase font-semibold font-mono">Meridians</div>
                  <div className="text-sm font-black font-mono text-orange-400">
                    🎯 {bullseyeCount}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-400 uppercase font-semibold font-mono">
                    {mode === 'daily' ? 'Mercator Boss' : 'Corridors'}
                  </div>
                  <div className="text-sm font-black font-mono text-amber-300">
                    {mode === 'daily'
                      ? beatBossArc
                        ? 'Beaten 🌐'
                        : 'Trapped'
                      : history.length}
                  </div>
                </div>
              </div>
            </div>

            {/* UTC Countdown for Daily */}
            {mode === 'daily' && !activeDateKey && (
              <div className="text-center mb-3 text-[11px] font-mono text-slate-400">
                Next Daily Calibration in{' '}
                <span className="text-orange-400 font-bold">{nextDailyCountdown}</span> UTC
              </div>
            )}

            {/* History Breakdown */}
            <div className="mb-4">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 font-mono">
                Arc Breakdown
              </div>
              <div
                className={`space-y-1.5 ${
                  history.length > 5 ? 'max-h-52 overflow-y-auto pr-1' : ''
                }`}
              >
                {history.map((h, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                      h.waypoint?.isBossArc
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : 'bg-[#121316] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm shrink-0">{getRoundEmoji(h)}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-white font-mono truncate">
                          {h.waypoint.origin.code} → {h.waypoint.dest.code}
                          {h.waypoint?.isBossArc && (
                            <span className="ml-1.5 text-[9px] text-amber-300 uppercase">BOSS</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {h.waypoint.origin.name} → {h.waypoint.dest.name}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 pl-2">
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDegrees(h.target)} (Δ{h.delta}°)
                      </span>
                      <span className="font-mono font-bold text-white">
                        +{h.earnedScore}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Share, Challenge, Visual Score Card & Quick Play Actions */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="w-full py-3.5 rounded-2xl bg-[#ff5722] hover:bg-orange-600 text-white font-black text-sm uppercase tracking-wider shadow-lg shadow-orange-950/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Calibration Report</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCreateChallenge}
                  className="py-2.5 px-3 rounded-xl bg-[#14151a] border border-slate-800 hover:border-orange-500/40 text-slate-200 font-bold text-[11px] uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 font-mono"
                >
                  <Swords className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>1v1 Link</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadScoreCard}
                  className="py-2.5 px-3 rounded-xl bg-[#14151a] border border-slate-800 hover:border-orange-500/40 text-slate-200 font-bold text-[11px] uppercase tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 font-mono"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>Save Card</span>
                </button>
              </div>

              {copyFeedback && (
                <div className="text-center text-xs font-bold text-emerald-400 animate-fadeIn font-mono">
                  {copyFeedback}
                </div>
              )}

              {/* Quick Secondary Play Loops */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={startBlitz}
                  className="py-2.5 px-2 rounded-xl bg-[#121316] border border-slate-800 hover:border-orange-500/40 text-slate-200 font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
                >
                  <Clock className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>Blitz</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setShowArchive(true);
                  }}
                  className="py-2.5 px-2 rounded-xl bg-[#121316] border border-slate-800 hover:border-orange-500/40 text-slate-200 font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
                >
                  <Calendar className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>Archive</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setGameOver(false);
                    setMode('menu');
                  }}
                  className="py-2.5 px-2 rounded-xl bg-[#0d0e11] border border-slate-800 text-slate-400 hover:text-white font-bold text-[11px] uppercase flex items-center justify-center gap-1 active:scale-[0.98] transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </div>

          {/* Cross-Game Suite Funnel + High-CPM 300x250 Post-Game Rectangle */}
          {!isStandalone && (
            <NextGameDrawer currentGameSlug="bearings" onSelectGame={onSelectGame} />
          )}

          <div className="w-full pt-3">
            <AdBanner game="bearings" format="rectangle" onSelectGame={onSelectGame} />
          </div>
        </div>
      )}

      {/* Time Challenge H5 Rewarded Ad Gate Modal */}
      {showBlitzGateModal && (
        <div
          onClick={() => setShowBlitzGateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl bg-[#121316] border border-orange-500/40 p-5 shadow-2xl text-slate-100 cursor-default"
          >
            <button
              type="button"
              onClick={() => setShowBlitzGateModal(false)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-4">
              <div className="w-12 h-12 mx-auto mb-2.5 rounded-2xl bg-orange-500/15 border border-orange-500/40 flex items-center justify-center text-orange-400">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-black text-white">Another Time Challenge?</h3>
              <p className="text-xs text-slate-400 mt-1">
                You&apos;ve completed today&apos;s free Time Challenge run. Watch a short ad for a bonus run or unlock unlimited play across Minty.red.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleWatchAdForBlitz}
                className="w-full py-3 rounded-2xl bg-[#ff5722] hover:bg-orange-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Watch Short Ad (+1 Run)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowBlitzGateModal(false);
                  openPassModal(
                    'plans',
                    'Unlock unlimited Time Challenge runs, full daily archive & 100% ad-free play'
                  );
                }}
                className="w-full py-2.5 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Unlock Unlimited (Arcade Pass)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Archive Picker Modal */}
      <GameArchivePicker
        gameSlug="bearings"
        isOpen={showArchive}
        onClose={() => setShowArchive(false)}
        onSelectDate={(date) => startDaily(date)}
        launchYear={2026}
        launchMonth={10}
      />
    </GameContainer>
  );
}

// Backward compatibility alias
export const BearingLockGame = BearingsGame;
