import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MISSIONS } from './datasets/missions';
import {
  generateProceduralDailyMissions,
  generateProceduralInfiniteMission,
} from './engine/missionGenerator';
import { evaluateInfiniteRating } from './engine/scoring';
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  MAX_DRAG_RADIUS,
  LAUNCH_SPEED_FACTOR,
  OFFSCREEN_INDICATOR_MARGIN,
  ORBIT_THEMES,
  stepPhysics,
  calculateTrajectory,
  calculateLaunchVelocity,
  getOffscreenDistance,
  isSubstantiallyEscaping,
  renderGravitationalGrid,
  renderPlanets,
  renderBonusStars,
  renderWormholes,
  renderTarget,
  renderLauncherBase,
  renderProbe,
  renderGhostShot,
  renderSlingshotAim,
  renderOffscreenIndicator,
  renderTutorialGuide,
} from './engine/physics';
import { shareOrDownloadFlightCard } from './utils/flightCardRenderer';
import { NavBar } from '../../shared/components/NavBar';
import { ConfettiCanvas } from '../../shared/components/ConfettiCanvas';
import { AdBanner } from '../../shared/components/AdBanner';
import { NextGameDrawer } from '../../shared/components/NextGameDrawer';
import { GameInfoFooter } from '../../shared/components/GameInfoFooter';
import { soundEngine } from '../../shared/audio/soundEngine';
import {
  getDailySeed,
  getTodayKey,
  saveGameScore,
  getGameStats,
  canPlayInfiniteMode,
  incrementDailyInfinitePlays,
  grantRewardedInfinitePlay,
  getDailyTelemetryScansUsed,
  incrementDailyTelemetryScans,
  saveArchiveScore,
} from '../../shared/storage/playerStorage';
import {
  isH5AdsEnabled,
  initH5Ads,
  showRewardedAd,
  showInterstitialAd,
  evaluateWarpCheckpointEligibility,
} from '../../shared/ads/h5AdsService';
import {
  trackGameStart,
  trackEvent,
  trackMonetizationEvent,
} from '../../shared/analytics/analyticsService';
import { useArcadePass } from '../../shared/context/ArcadePassContext';
import { GameArchivePicker } from '../../shared/components/GameArchivePicker';
import { isDevSite } from '../../shared/utils/environment';
import {
  shareResult,
  copyShareText,
} from '../../shared/share/shareService';
import {
  encodeChallenge,
  decodeChallenge,
} from '../../shared/challenge/challengeCodec';
import {
  RotateCcw,
  Share2,
  Swords,
  Trophy,
  Flame,
  Sparkles,
  Orbit,
  Check,
  Star,
  Lock,
  Infinity as InfinityIcon,
  Calendar,
  X,
  Crown,
  Image as ImageIcon,
  Globe,
  Radar,
  Play,
} from 'lucide-react';

const TOTAL_MISSIONS = 5;
const PAR_PROBES = 10;
const MAX_EFFICIENCY_BONUS = 10000;
const PROBE_PENALTY_STEP = 1250;
const FLAWLESS_BONUS = 2500;
const FIXED_STEP_MS = 1000 / 60;
const ORBITDROP_LAUNCH_DATE_UTC = Date.UTC(2026, 10, 24); // 2026-11-24 = Puzzle #1
const DAILY_RESULT_STORAGE_KEY = 'minty_orbitdrop_daily_result_v1';
const TELEMETRY_INTRO_STORAGE_KEY = 'minty_orbitdrop_telemetry_intro_seen_v1';

function hasSeenTelemetryIntro() {
  try {
    return localStorage.getItem(TELEMETRY_INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTelemetryIntroSeen() {
  try {
    localStorage.setItem(TELEMETRY_INTRO_STORAGE_KEY, '1');
  } catch (_) {}
}

// Custom Themes Feature Flag
const ENABLE_CUSTOM_THEMES = true;

export const calcEfficiencyBonus = (probesUsed) => {
  const penalty = Math.max(0, probesUsed - PAR_PROBES) * PROBE_PENALTY_STEP;
  return Math.max(0, MAX_EFFICIENCY_BONUS - penalty);
};

export function getDailyPuzzleNumber(dateKey) {
  const key = dateKey || getTodayKey();
  const parts = key.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.floor((targetUtc - ORBITDROP_LAUNCH_DATE_UTC) / 86400000) + 1;
  return diffDays >= 1 ? diffDays : null;
}

function loadSavedDailyResult(dateKey) {
  try {
    const raw = localStorage.getItem(DAILY_RESULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.dateKey === dateKey && Array.isArray(parsed.missionHistory)) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

function persistDailyResult(payload) {
  try {
    localStorage.setItem(DAILY_RESULT_STORAGE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

export function OrbitDropGame({ onHome, onSelectGame, challengeCode, isStandalone = false }) {
  // Detect standalone or itch.io host
  const isItchHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('itch') ||
      window.location.hostname.includes('hwcdn.net') ||
      window.location.protocol === 'file:');
  const isUnlimitedMode = isStandalone || isItchHost || isDevSite();

  // Dev Mode: enabled on dev sites (e.g. dev.minty.red), via ?dev=true, or 5 taps on the mission label
  const [isDevMode, setIsDevMode] = useState(() => isDevSite());
  const devTapCountRef = useRef(0);

  const { isPassHolder, openPassModal } = useArcadePass();

  // Player stats
  const [stats, setStats] = useState(() => getGameStats('orbitdrop'));

  // Customization & Unlocked Themes (stored in localStorage)
  const [customization, setCustomization] = useState(() => {
    const isDev = isDevSite();
    const allThemeKeys = Object.keys(ORBIT_THEMES);
    const initialStats = getGameStats('orbitdrop');
    const dayStreak = Math.max(initialStats.currentStreak || 0, initialStats.maxStreak || 0);
    try {
      const raw = localStorage.getItem('bobby_orbitdrop_customization');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          activeTheme: parsed.activeTheme || 'default',
          unlockedThemes: isDev ? allThemeKeys : parsed.unlockedThemes || ['default'],
          maxInfiniteSector: parsed.maxInfiniteSector || 0,
          maxStreak: dayStreak,
        };
      }
    } catch (_) {}
    return {
      activeTheme: 'default',
      unlockedThemes: isDev ? allThemeKeys : ['default'],
      maxInfiniteSector: 0,
      maxStreak: dayStreak,
    };
  });
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (!showSettings) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowSettings(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSettings]);
  const [unlockToast, setUnlockToast] = useState(null);
  const unlockToastTimerRef = useRef(null);

  const currentTheme = ENABLE_CUSTOM_THEMES
    ? ORBIT_THEMES[customization.activeTheme] || ORBIT_THEMES.default
    : ORBIT_THEMES.default;

  const triggerUnlockToast = useCallback((themeObj) => {
    if (!ENABLE_CUSTOM_THEMES || !themeObj) return;
    clearTimeout(unlockToastTimerRef.current);
    setUnlockToast(themeObj);
    unlockToastTimerRef.current = setTimeout(() => {
      setUnlockToast(null);
    }, 5200);
  }, []);

  // Check and unlock themes based on daily streak (days) & sector milestones
  const customizationRef = useRef(customization);
  customizationRef.current = customization;

  const checkThemeUnlocks = useCallback(
    (streakDaysVal = 0, sectorVal = 0) => {
      const prev = customizationRef.current;
      const isDev = isDevMode || isDevSite();
      const prevUnlocked = prev.unlockedThemes || ['default'];
      const unlocked = new Set(isDev ? Object.keys(ORBIT_THEMES) : prevUnlocked);
      const maxSector = Math.max(prev.maxInfiniteSector || 0, sectorVal || 0);
      const maxStrk = Math.max(prev.maxStreak || 0, streakDaysVal || 0);

      let newlyUnlocked = null;

      Object.values(ORBIT_THEMES).forEach((t) => {
        if (t.unlockType === 'streak' && maxStrk >= t.unlockReq) {
          if (!unlocked.has(t.id)) {
            unlocked.add(t.id);
            newlyUnlocked = t;
          }
        } else if (t.unlockType === 'sector' && maxSector >= t.unlockReq) {
          if (!unlocked.has(t.id)) {
            unlocked.add(t.id);
            newlyUnlocked = t;
          }
        }
      });

      const nextUnlockedArr = Array.from(unlocked);
      const hasChanged =
        nextUnlockedArr.length !== prevUnlocked.length ||
        maxSector !== (prev.maxInfiniteSector || 0) ||
        maxStrk !== (prev.maxStreak || 0);

      if (!hasChanged) return;

      const updated = {
        ...prev,
        unlockedThemes: nextUnlockedArr,
        maxInfiniteSector: maxSector,
        maxStreak: maxStrk,
      };
      customizationRef.current = updated;
      setCustomization(updated);

      try {
        localStorage.setItem('bobby_orbitdrop_customization', JSON.stringify(updated));
      } catch (_) {}

      if (ENABLE_CUSTOM_THEMES && newlyUnlocked) {
        soundEngine.playBullseye();
        triggerUnlockToast(newlyUnlocked);
      }
    },
    [isDevMode, triggerUnlockToast]
  );

  // Game Modes: 'daily' | 'infinite' | 'challenge'
  const [mode, setMode] = useState('daily');
  // Instant Play: boots directly into 'playing' (or 'gameover' if today's daily is already done & locked)
  const [gameState, setGameState] = useState('playing'); // 'playing' | 'gameover'
  const [activeChallenge, setActiveChallenge] = useState(null);
  const [showArchive, setShowArchive] = useState(false);
  const [activeDateKey, setActiveDateKey] = useState(null);
  const [currentMissionIdx, setCurrentMissionIdx] = useState(0);
  const [missionsList, setMissionsList] = useState([]);
  const [totalProbesUsed, setTotalProbesUsed] = useState(0);
  const [score, setScore] = useState(0);
  const [missionAttempts, setMissionAttempts] = useState(0);
  const [streakCount, setStreakCount] = useState(0);
  const [missionHistory, setMissionHistory] = useState([]);
  const [showConfetti, setShowConfetti] = useState(false);
  const [shareNotice, setShareNotice] = useState(null);
  const [challengeLinkCopied, setChallengeLinkCopied] = useState(false);
  const [isResetGlowing, setIsResetGlowing] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);
  const [dailyGlobalStats, setDailyGlobalStats] = useState(null);
  const [telemetryScanActive, setTelemetryScanActive] = useState(false);
  const [freeScansUsedToday, setFreeScansUsedToday] = useState(() =>
    getDailyTelemetryScansUsed('orbitdrop')
  );
  const [showInfiniteGateModal, setShowInfiniteGateModal] = useState(false);
  const [showTelemetryIntro, setShowTelemetryIntro] = useState(false);
  const [warpCheckpoint, setWarpCheckpoint] = useState(null);
  const [checkpointNotice, setCheckpointNotice] = useState(false);

  // Canvas & animation refs
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const probeStateRef = useRef(null);
  const infiniteRunSeedRef = useRef(Math.floor(Date.now() % 1000000000));
  const telemetryScanActiveRef = useRef(false);
  telemetryScanActiveRef.current = telemetryScanActive;
  const telemetryIntroSeenRef = useRef(hasSeenTelemetryIntro());
  const isFirstSessionRef = useRef((stats.gamesPlayed || 0) === 0);
  const interstitialSchedulerRef = useRef({
    runStartAt: Date.now(),
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });
  const warpCheckpointTimerRef = useRef(null);
  const checkpointNoticeTimerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef(null);
  const dragCurrentRef = useRef(null);
  const lastShotRef = useRef(null);
  const activeLaunchMetaRef = useRef(null);
  const lastTensionBucketRef = useRef(0);
  const screenShakeRef = useRef(0);
  const particlesRef = useRef([]);
  const floatingAlertsRef = useRef([]);
  const lastVibrateRef = useRef(0);
  const flightTimeoutRef = useRef(null);
  const hasFlightTimedOutRef = useRef(false);
  const isResetGlowingRef = useRef(false);
  const resetTimerRef = useRef(null);
  const currentMissionRef = useRef(null);
  const initializedRef = useRef(false);

  // State refs for animation loop / timer callbacks
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const activeDateKeyRef = useRef(activeDateKey);
  activeDateKeyRef.current = activeDateKey;
  const currentMissionIdxRef = useRef(currentMissionIdx);
  currentMissionIdxRef.current = currentMissionIdx;
  const missionsListRef = useRef(missionsList);
  missionsListRef.current = missionsList;
  const currentThemeRef = useRef(currentTheme);
  currentThemeRef.current = currentTheme;
  const totalProbesUsedRef = useRef(totalProbesUsed);
  totalProbesUsedRef.current = totalProbesUsed;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const missionAttemptsRef = useRef(missionAttempts);
  missionAttemptsRef.current = missionAttempts;
  const streakCountRef = useRef(streakCount);
  streakCountRef.current = streakCount;
  const missionHistoryRef = useRef(missionHistory);
  missionHistoryRef.current = missionHistory;

  const activeMission = missionsList[currentMissionIdx] || null;
  currentMissionRef.current = activeMission;

  const isDailyLocked =
    stats.todayCompleted && !(isDevMode || isDevSite() || isUnlimitedMode);

  // Handle secret 5-tap to toggle Dev Mode
  const handleTitleTap = () => {
    devTapCountRef.current += 1;
    if (devTapCountRef.current >= 5) {
      setIsDevMode((prev) => !prev);
      soundEngine.playCorrect();
      setStatusBanner({
        text: 'Dev Mode toggled: Daily lock bypassed & all skins unlocked',
        type: 'info',
      });
      devTapCountRef.current = 0;
    }
  };

  // Show today's persisted completed Daily Scorecard (for returning players)
  const openCompletedDailyScorecard = useCallback(() => {
    const today = getTodayKey();
    const saved = loadSavedDailyResult(today);
    setMode('daily');
    setActiveDateKey(null);
    setActiveChallenge(null);
    setShowConfetti(false);
    setShareNotice(null);
    setChallengeLinkCopied(false);
    setDailyGlobalStats(null);

    if (saved) {
      setScore(saved.score || 0);
      scoreRef.current = saved.score || 0;
      setTotalProbesUsed(saved.totalProbesUsed || TOTAL_MISSIONS);
      totalProbesUsedRef.current = saved.totalProbesUsed || TOTAL_MISSIONS;
      setMissionHistory(saved.missionHistory || []);
      missionHistoryRef.current = saved.missionHistory || [];

      // Fetch live global daily percentile silently if available
      fetch(
        `/api/orbitdrop/daily-stats?date=${encodeURIComponent(today)}&score=${encodeURIComponent(saved.score || 0)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && data.live && data.count >= 2) {
            setDailyGlobalStats(data);
          }
        })
        .catch(() => {});
    } else {
      // Fallback for players who completed today before result persistence shipped
      setScore(stats.highScore || 0);
      scoreRef.current = stats.highScore || 0;
      setTotalProbesUsed(PAR_PROBES);
      totalProbesUsedRef.current = PAR_PROBES;
      setMissionHistory(
        Array.from({ length: TOTAL_MISSIONS }, (_, idx) => ({
          mission: { id: `done-${idx + 1}`, name: `Mission ${idx + 1}`, parScore: 1000 },
          success: true,
          attempts: 2,
          bullseye: false,
          parScore: 1000,
          accuracyBonus: 500,
          slingshotBonus: 0,
          score: 1500,
        }))
      );
    }
    setGameState('gameover');
  }, [stats.highScore]);

  // Initialize mission set based on mode (solvability-verified procedural missions)
  const initGameSession = useCallback(
    (chosenMode = 'daily', customDateKey = null, challengePayload = null, silent = false) => {
      let missions = [];

      if (chosenMode === 'challenge' && challengePayload?.seed) {
        missions = generateProceduralDailyMissions(challengePayload.seed);
        setActiveChallenge(challengePayload);
        setActiveDateKey(null);
      } else if (chosenMode === 'daily') {
        const seed = getDailySeed(customDateKey);
        missions = generateProceduralDailyMissions(seed);
        setActiveChallenge(null);
        setActiveDateKey(customDateKey);
      } else {
        const freshRunSeed = Math.floor((Date.now() + Math.random() * 100000) % 1000000000);
        infiniteRunSeedRef.current = freshRunSeed;
        missions = [generateProceduralInfiniteMission(0, freshRunSeed)];
        setActiveChallenge(null);
        setActiveDateKey(null);
      }

      setDailyGlobalStats(null);
      setTelemetryScanActive(false);
      telemetryScanActiveRef.current = false;
      setWarpCheckpoint(null);
      setCheckpointNotice(false);
      clearTimeout(warpCheckpointTimerRef.current);
      clearTimeout(checkpointNoticeTimerRef.current);

      if (chosenMode === 'infinite') {
        interstitialSchedulerRef.current = {
          runStartAt: Date.now(),
          adsShownInRun: 0,
          lastInterstitialAt: 0,
          lastRewardedAt: 0,
          deferredFromStruggle: false,
          deferredSectorsCount: 0,
        };
      }

      setMode(chosenMode);
      modeRef.current = chosenMode;
      setMissionsList(missions);
      missionsListRef.current = missions;
      setCurrentMissionIdx(0);
      currentMissionIdxRef.current = 0;
      setTotalProbesUsed(0);
      totalProbesUsedRef.current = 0;
      setScore(0);
      scoreRef.current = 0;
      setStreakCount(0);
      streakCountRef.current = 0;
      setMissionAttempts(0);
      missionAttemptsRef.current = 0;
      setMissionHistory([]);
      missionHistoryRef.current = [];
      setShowConfetti(false);
      setShareNotice(null);
      setChallengeLinkCopied(false);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      setTelemetryScanActive(false);
      telemetryScanActiveRef.current = false;
      lastShotRef.current = null;
      activeLaunchMetaRef.current = null;
      screenShakeRef.current = 0;
      clearTimeout(flightTimeoutRef.current);
      clearTimeout(resetTimerRef.current);

      const firstMission = missions[0];
      if (firstMission) {
        probeStateRef.current = {
          pos: { ...firstMission.launcher },
          vel: { x: 0, y: 0 },
          radius: 5,
          trail: [],
          status: 'ready',
        };
        setStatusBanner({
          text: firstMission.name || 'Mission 1',
          type: 'info',
        });
      }

      isDraggingRef.current = false;
      dragStartRef.current = null;
      dragCurrentRef.current = null;
      particlesRef.current = [];
      floatingAlertsRef.current = [];

      setGameState('playing');
      try {
        trackGameStart('orbitdrop', chosenMode);
      } catch (_) {}
      if (!silent) {
        soundEngine.playTap();
      }
    },
    []
  );

  // Launch Infinite Sectors mode (free daily run -> Rewarded Ad choice when H5 enabled -> Arcade Pass)
  const handleLaunchInfinite = useCallback(() => {
    soundEngine.playTap();
    if (!isUnlimitedMode && !isPassHolder && !isDevMode) {
      const check = canPlayInfiniteMode('orbitdrop', isPassHolder);
      if (!check.allowed) {
        if (isH5AdsEnabled({ isPassHolder, isStandalone: isUnlimitedMode })) {
          setShowInfiniteGateModal(true);
          return;
        }
        openPassModal(
          'plans',
          "You've used today's free Infinite run. Unlock unlimited Infinite play, archives & all themes with the Arcade Pass."
        );
        return;
      }
      incrementDailyInfinitePlays('orbitdrop');
    }
    initGameSession('infinite');
  }, [isUnlimitedMode, isPassHolder, isDevMode, openPassModal, initGameSession]);

  // Watch a voluntary Rewarded Ad for +1 Extra Infinite Run
  const handleWatchAdForInfinite = useCallback(() => {
    setShowInfiniteGateModal(false);
    showRewardedAd({
      name: 'orbitdrop_extra_infinite',
      isPassHolder,
      isStandalone: isUnlimitedMode,
      onReward: () => {
        grantRewardedInfinitePlay('orbitdrop');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('orbitdrop');
        initGameSession('infinite');
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Infinite runs & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  }, [isPassHolder, isUnlimitedMode, initGameSession, openPassModal]);

  // Activate Telemetry Scan (2.5x extended trajectory preview for next shot; unlocked only after 2+ tries)
  const handleRequestTelemetryScan = useCallback(() => {
    if (telemetryScanActiveRef.current) return;
    soundEngine.playTap();

    const activateScan = (source) => {
      setTelemetryScanActive(true);
      telemetryScanActiveRef.current = true;
      soundEngine.playOrbitBonus();
      setStatusBanner({
        text: 'Telemetry Scan active: 2.5× arc preview on next shot',
        type: 'info',
      });
      trackMonetizationEvent('telemetry_scan_used', { mode: modeRef.current, source });
    };

    // Pass holders & dev/standalone get unlimited Telemetry Scans
    if (isPassHolder || isUnlimitedMode || isDevMode) {
      activateScan(isPassHolder ? 'pass' : 'unlimited');
      return;
    }

    // Free users get 1 free daily sample scan so they experience it before H5 ads / Pass
    const usedToday = getDailyTelemetryScansUsed('orbitdrop');
    if (usedToday < 1) {
      const nextCount = incrementDailyTelemetryScans('orbitdrop');
      setFreeScansUsedToday(nextCount);
      activateScan('free_daily_sample');
      return;
    }

    // Additional scans: opt-in Rewarded Ad when H5 Ads is active, else Arcade Pass upsell
    if (isH5AdsEnabled({ isPassHolder, isStandalone: isUnlimitedMode })) {
      showRewardedAd({
        name: 'orbitdrop_telemetry_scan',
        isPassHolder,
        isStandalone: isUnlimitedMode,
        onReward: () => {
          interstitialSchedulerRef.current.lastRewardedAt = Date.now();
          activateScan('rewarded_ad');
        },
        onUnavailable: () => {
          openPassModal(
            'plans',
            "You've used today's free Telemetry Scan. Unlock unlimited Telemetry Scans & ad-free play with the Arcade Pass."
          );
        },
      });
      return;
    }

    openPassModal(
      'plans',
      "You've used today's free Telemetry Scan. Unlock unlimited Telemetry Scans & ad-free play with the Arcade Pass."
    );
  }, [isPassHolder, isUnlimitedMode, isDevMode, openPassModal]);

  // Launch Daily Expedition (or open completed scorecard if locked)
  const handleLaunchDaily = useCallback(
    (customDateKey = null) => {
      soundEngine.playTap();
      if (!customDateKey && isDailyLocked) {
        openCompletedDailyScorecard();
        return;
      }
      initGameSession('daily', customDateKey);
    },
    [isDailyLocked, openCompletedDailyScorecard, initGameSession]
  );

  // Instant Play boot effect: Challenge -> Saved Daily Scorecard (if done & locked) -> Today's Daily Mission 1
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    if (challengeCode) {
      const decoded = decodeChallenge(challengeCode);
      if (decoded && (!decoded.gameSlug || decoded.gameSlug === 'orbitdrop') && decoded.seed) {
        initGameSession('challenge', null, decoded, true);
        return;
      }
    }

    const currentStats = getGameStats('orbitdrop');
    const lockedOnBoot = currentStats.todayCompleted && !isUnlimitedMode && !isDevMode;
    if (lockedOnBoot) {
      openCompletedDailyScorecard();
    } else {
      initGameSession('daily', null, null, true);
    }
  }, [challengeCode, isUnlimitedMode, isDevMode, initGameSession, openCompletedDailyScorecard]);

  // Handle late challengeCode URL navigation changes
  useEffect(() => {
    if (!initializedRef.current || !challengeCode) return;
    const decoded = decodeChallenge(challengeCode);
    if (
      decoded &&
      (!decoded.gameSlug || decoded.gameSlug === 'orbitdrop') &&
      decoded.seed &&
      activeChallenge?.seed !== decoded.seed
    ) {
      initGameSession('challenge', null, decoded, true);
    }
  }, [challengeCode, activeChallenge?.seed, initGameSession]);

  // Initialize H5 Games Ads safely on mount (no-op unless VITE_H5_ADS_ENABLED=true or ?h5test=true)
  useEffect(() => {
    initH5Ads();
  }, []);

  // Sync unlocks from existing stats on mount
  useEffect(() => {
    const bestStreak = Math.max(stats.currentStreak || 0, stats.maxStreak || 0);
    checkThemeUnlocks(bestStreak, customization.maxInfiniteSector || 0);
  }, [stats.currentStreak, stats.maxStreak, checkThemeUnlocks, customization.maxInfiniteSector]);

  // Update probe position & clear ghost shot when mission index changes
  useEffect(() => {
    if (activeMission && gameState === 'playing') {
      clearTimeout(flightTimeoutRef.current);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      setTelemetryScanActive(false);
      telemetryScanActiveRef.current = false;
      lastShotRef.current = null;
      activeLaunchMetaRef.current = null;
      probeStateRef.current = {
        pos: { ...activeMission.launcher },
        vel: { x: 0, y: 0 },
        radius: 5,
        trail: [],
        status: 'ready',
      };
      setMissionAttempts(0);
      missionAttemptsRef.current = 0;
      isDraggingRef.current = false;
      dragStartRef.current = null;
      dragCurrentRef.current = null;
      particlesRef.current = [];
      setStatusBanner({
        text:
          activeMission.name ||
          (mode === 'infinite'
            ? `Sector ${currentMissionIdx + 1}`
            : `Mission ${currentMissionIdx + 1}`),
        type: 'info',
      });
    }
  }, [currentMissionIdx, activeMission, gameState, mode]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(flightTimeoutRef.current);
      clearTimeout(resetTimerRef.current);
      clearTimeout(unlockToastTimerRef.current);
      clearTimeout(warpCheckpointTimerRef.current);
      clearTimeout(checkpointNoticeTimerRef.current);
    };
  }, []);

  // Save current flight trail into ghost reference before resetting
  const recordGhostFromProbe = useCallback((probe) => {
    if (!probe || !activeLaunchMetaRef.current) return;
    lastShotRef.current = {
      ...activeLaunchMetaRef.current,
      trail: probe.trail ? probe.trail.slice() : [],
    };
  }, []);

  // Finish game session
  const finishGameSession = useCallback(
    (isVictory = true) => {
      setGameState('gameover');
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      clearTimeout(resetTimerRef.current);
      clearTimeout(flightTimeoutRef.current);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;

      const currentMode = modeRef.current;
      const currentArchiveKey = activeDateKeyRef.current;
      const history = missionHistoryRef.current;
      const correctCount = history.filter((h) => h.success).length;
      const probesUsed = totalProbesUsedRef.current;
      const isFiveMissionRun = currentMode === 'daily' || currentMode === 'challenge';

      let finalScore = scoreRef.current;
      if (isVictory && isFiveMissionRun && correctCount === TOTAL_MISSIONS) {
        const efficiencyBonus = calcEfficiencyBonus(probesUsed);
        finalScore += efficiencyBonus;

        const isFlawlessRun =
          history.length === TOTAL_MISSIONS && history.every((m) => m.bullseye);
        if (isFlawlessRun) {
          finalScore += FLAWLESS_BONUS;
        }
      }

      scoreRef.current = finalScore;
      setScore(finalScore);

      let updatedStats = getGameStats('orbitdrop');
      if (currentMode === 'daily' && currentArchiveKey) {
        saveArchiveScore('orbitdrop', currentArchiveKey, finalScore);
      } else if (currentMode !== 'challenge') {
        updatedStats = saveGameScore(
          'orbitdrop',
          finalScore,
          currentMode === 'daily',
          correctCount
        );
        setStats(updatedStats);
      }

      // Persist today's completed daily scorecard + trajectory snapshots for returning players
      if (currentMode === 'daily' && !currentArchiveKey && isVictory) {
        const today = getTodayKey();
        const isFlawlessRun =
          history.length === TOTAL_MISSIONS && history.every((m) => m.bullseye);
        persistDailyResult({
          dateKey: today,
          score: finalScore,
          totalProbesUsed: probesUsed,
          missionHistory: history.map((h) => ({
            mission: {
              id: h.mission?.id,
              name: h.mission?.name,
              parScore: h.parScore || 1000,
            },
            success: h.success,
            attempts: h.attempts,
            bullseye: h.bullseye,
            parScore: h.parScore,
            accuracyBonus: h.accuracyBonus,
            slingshotBonus: h.slingshotBonus,
            starBonus: h.starBonus || 0,
            starsCollected: h.starsCollected || 0,
            score: h.score,
            snapshot: h.snapshot || null,
          })),
          completedAt: Date.now(),
        });

        // Submit anonymous completion to Cloudflare Edge daily stats for global percentile
        fetch('/api/orbitdrop/daily-stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateKey: today,
            score: finalScore,
            probes: probesUsed,
            flawless: isFlawlessRun,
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

      const dayStreak = Math.max(updatedStats.currentStreak || 0, updatedStats.maxStreak || 0);
      checkThemeUnlocks(dayStreak, currentMode === 'infinite' ? correctCount : 0);

      if (isVictory) {
        setShowConfetti(true);
        soundEngine.playPortalCapture(true);
      } else {
        soundEngine.playPlanetCrash();
      }
    },
    [checkThemeUnlocks]
  );

  // Particle explosion effect
  const spawnExplosion = (x, y, color = '#f43f5e', count = 26) => {
    const list = [];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 1.5 + Math.random() * 4.5;
      list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 3,
        color,
        alpha: 1.0,
        decay: 0.02 + Math.random() * 0.03,
      });
    }
    particlesRef.current = [...particlesRef.current, ...list];
  };

  // Warp particle burst when entering portal
  const spawnWarpBurst = (x, y) => {
    const list = [];
    const colors = currentThemeRef.current?.portalParticles || [
      '#34d399',
      '#38bdf8',
      '#a7f3d0',
      '#ffffff',
    ];
    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      list.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 3.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1.0,
        decay: 0.025,
      });
    }
    particlesRef.current = [...particlesRef.current, ...list];
  };

  // Reset probe back to launcher after crash, drift, or manual abort
  const resetProbeToLauncher = useCallback(() => {
    clearTimeout(flightTimeoutRef.current);
    setIsResetGlowing(false);
    isResetGlowingRef.current = false;
    hasFlightTimedOutRef.current = false;
    lastVibrateRef.current = 0;
    if (!currentMissionRef.current) return;
    probeStateRef.current = {
      pos: { ...currentMissionRef.current.launcher },
      vel: { x: 0, y: 0 },
      radius: 5,
      trail: [],
      status: 'ready',
    };
    isDraggingRef.current = false;
    dragStartRef.current = null;
    dragCurrentRef.current = null;

    // First time Telemetry Scan becomes available (>= 2 attempts), show a one-time explainer modal
    if (missionAttemptsRef.current >= 2 && !telemetryIntroSeenRef.current) {
      telemetryIntroSeenRef.current = true;
      markTelemetryIntroSeen();
      setShowTelemetryIntro(true);
    }
  }, []);

  // Handle successful portal insertion
  const handleMissionSuccess = useCallback(
    (probe) => {
      spawnWarpBurst(probe.pos.x, probe.pos.y);

      const mission = currentMissionRef.current;
      if (!mission) return;

      const attempts = Math.max(1, missionAttemptsRef.current);
      const isBullseye = attempts === 1;
      soundEngine.playPortalCapture(isBullseye);

      const accuracyBonus =
        isBullseye ? 1000 : attempts === 2 ? 500 : attempts === 3 ? 250 : 100;
      const assists = probe?.slingshotPlanets ? probe.slingshotPlanets.length : 0;
      const slingshotBonus = assists * 250;
      const starsCollected = probe?.collectedStars ? probe.collectedStars.length : 0;
      const starBonus = starsCollected * 500;
      const missionScore = (mission.parScore || 1000) + accuracyBonus + slingshotBonus + starBonus;
      const completedMode = modeRef.current;

      scoreRef.current += missionScore;
      setScore(scoreRef.current);
      const newStreak = streakCountRef.current + 1;
      setStreakCount(newStreak);
      streakCountRef.current = newStreak;
      if (newStreak >= 2) {
        soundEngine.playStreak();
      }

      const currentCompleted = currentMissionIdxRef.current + 1;
      const currentDayStreak = Math.max(stats.currentStreak || 0, stats.maxStreak || 0);
      checkThemeUnlocks(currentDayStreak, modeRef.current === 'infinite' ? currentCompleted : 0);

      // Compact trajectory snapshot for the 1200x630 visual Flight Path Art Card
      const rawTrail = probe?.trail || [];
      const compactTrail = rawTrail
        .filter((_, idx) => idx % 2 === 0 || idx === rawTrail.length - 1)
        .map((pt) => (pt.gap ? { gap: true } : { x: Math.round(pt.x), y: Math.round(pt.y) }));

      const historyItem = {
        mission,
        success: true,
        attempts,
        bullseye: isBullseye,
        parScore: mission.parScore || 1000,
        accuracyBonus,
        slingshotBonus,
        starBonus,
        starsCollected,
        score: missionScore,
        snapshot: {
          launcher: mission.launcher,
          target: mission.target,
          planets: (mission.planets || []).map((p) => ({
            x: p.x,
            y: p.y,
            radius: p.radius,
            color: p.color,
            repulsive: Boolean(p.repulsive),
          })),
          bonusStars: (mission.bonusStars || []).map((s) => ({ x: s.x, y: s.y })),
          wormholes: (mission.wormholes || []).map((w) => ({
            entry: { x: w.entry.x, y: w.entry.y },
            exit: { x: w.exit.x, y: w.exit.y },
          })),
          trail: compactTrail,
        },
      };
      setMissionHistory((h) => {
        const next = [...h, historyItem];
        missionHistoryRef.current = next;
        return next;
      });

      try {
        trackEvent('orbitdrop_mission_complete', {
          mode: modeRef.current,
          mission_index: currentCompleted,
          mission_id: mission.id,
          attempts,
          bullseye: isBullseye,
          assists,
          stars_collected: starsCollected,
        });
      } catch (_) {}

      const bonusSuffix = starBonus > 0 ? ` +★${starBonus}` : '';
      setStatusBanner({
        text: isBullseye
          ? `🎯 BULLSEYE! (+1,000${bonusSuffix})`
          : `PORTAL REACHED! (+${accuracyBonus}${bonusSuffix})`,
        type: 'success',
      });

      clearTimeout(flightTimeoutRef.current);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      clearTimeout(resetTimerRef.current);

      resetTimerRef.current = setTimeout(() => {
        if (completedMode === 'infinite' || modeRef.current === 'infinite') {
          const advanceInfiniteSector = () => {
            const nextIdx = currentMissionIdxRef.current + 1;
            const prevList = missionsListRef.current || [];
            const nextList = prevList.slice();
            if (!nextList[nextIdx]) {
              let generated = null;
              try {
                generated = generateProceduralInfiniteMission(nextIdx, infiniteRunSeedRef.current);
              } catch (_) {
                generated = null;
              }
              if (!generated || !generated.launcher || !generated.target) {
                const fallbackBase = MISSIONS[nextIdx % MISSIONS.length];
                generated = {
                  ...fallbackBase,
                  id: `inf-fb-${nextIdx + 1}`,
                  name: `Sector ${nextIdx + 1}: ${fallbackBase.name}`,
                  wormholes: [],
                  bonusStars: [],
                };
              }
              nextList[nextIdx] = generated;
            }
            missionsListRef.current = nextList;
            currentMissionIdxRef.current = nextIdx;
            setMissionsList(nextList);
            setCurrentMissionIdx(nextIdx);
          };

          // Evaluate Hook-Then-Cadence + Struggle Deferral Warp Checkpoint
          const h5Active = isH5AdsEnabled({
            isPassHolder,
            isStandalone: isUnlimitedMode,
          });
          const evaluation = evaluateWarpCheckpointEligibility(
            interstitialSchedulerRef.current,
            {
              now: Date.now(),
              mode: 'infinite',
              isFirstSession: isFirstSessionRef.current,
              isPassHolder,
              isStandalone: isUnlimitedMode,
              h5Enabled: h5Active,
              sectorsCleared: currentCompleted,
              attemptsOnClearedSector: attempts,
            }
          );
          interstitialSchedulerRef.current = evaluation.nextState;

          if (evaluation.eligible) {
            setWarpCheckpoint({ nextSectorNumber: currentCompleted + 1 });
            clearTimeout(warpCheckpointTimerRef.current);
            warpCheckpointTimerRef.current = setTimeout(() => {
              showInterstitialAd({
                name: 'orbitdrop_warp_checkpoint',
                type: 'next',
                isPassHolder,
                isStandalone: isUnlimitedMode,
                onDone: () => {
                  setWarpCheckpoint(null);
                  advanceInfiniteSector();
                  setCheckpointNotice(true);
                  clearTimeout(checkpointNoticeTimerRef.current);
                  checkpointNoticeTimerRef.current = setTimeout(() => {
                    setCheckpointNotice(false);
                  }, 6000);
                },
              });
            }, 850);
          } else {
            advanceInfiniteSector();
          }
        } else {
          const nextIdx = currentMissionIdxRef.current + 1;
          if (nextIdx >= TOTAL_MISSIONS || nextIdx >= missionsListRef.current.length) {
            finishGameSession(true);
          } else {
            currentMissionIdxRef.current = nextIdx;
            setCurrentMissionIdx(nextIdx);
          }
        }
      }, 1050);
    },
    [stats.currentStreak, stats.maxStreak, checkThemeUnlocks, finishGameSession, isPassHolder, isUnlimitedMode]
  );

  // Handle crash into planet (unlimited lives - saves ghost trail & resets probe)
  const handleMissionCrash = useCallback(
    (probe) => {
      clearTimeout(flightTimeoutRef.current);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      lastVibrateRef.current = 0;
      recordGhostFromProbe(probe);
      screenShakeRef.current = 6.5;
      soundEngine.playPlanetCrash();
      spawnExplosion(probe.pos.x, probe.pos.y, '#f43f5e', 28);
      setStreakCount(0);
      streakCountRef.current = 0;

      clearTimeout(resetTimerRef.current);
      setStatusBanner({
        text: `IMPACT! Probe #${missionAttemptsRef.current} destroyed`,
        type: 'crash',
      });
      resetTimerRef.current = setTimeout(() => {
        resetProbeToLauncher();
        setStatusBanner({ text: 'Adjust from ghost trail & launch again', type: 'info' });
      }, 820);
    },
    [recordGhostFromProbe, resetProbeToLauncher]
  );

  // Handle deep space escape (unlimited lives - saves ghost trail & resets probe)
  const handleMissionLost = useCallback(
    (probe) => {
      clearTimeout(flightTimeoutRef.current);
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      lastVibrateRef.current = 0;
      recordGhostFromProbe(probe);
      soundEngine.playPlanetCrash();
      setStreakCount(0);
      streakCountRef.current = 0;

      clearTimeout(resetTimerRef.current);
      const isEscapeVelocity = probe?.collision?.reason === 'escape_velocity';
      setStatusBanner({
        text: isEscapeVelocity
          ? `ESCAPE VELOCITY! Probe #${missionAttemptsRef.current} lost`
          : `DEEP SPACE DRIFT! Probe #${missionAttemptsRef.current} lost`,
        type: 'crash',
      });
      resetTimerRef.current = setTimeout(() => {
        resetProbeToLauncher();
        setStatusBanner({ text: 'Probe ready at launch pad', type: 'info' });
      }, 820);
    },
    [recordGhostFromProbe, resetProbeToLauncher]
  );

  // Refs for latest callbacks inside RAF loop
  const handlersRef = useRef({
    handleMissionSuccess,
    handleMissionCrash,
    handleMissionLost,
  });
  handlersRef.current = {
    handleMissionSuccess,
    handleMissionCrash,
    handleMissionLost,
  };

  // Main Fixed-60Hz Timestep + HiDPI Retina Canvas Game Loop
  useEffect(() => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Configure crisp HiDPI / Retina backing store
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== CANVAS_WIDTH * dpr || canvas.height !== CANVAS_HEIGHT * dpr) {
      canvas.width = CANVAS_WIDTH * dpr;
      canvas.height = CANVAS_HEIGHT * dpr;
    }

    let animationId;
    let simTick = 0;
    let lastTimestamp = performance.now();
    let accumulator = 0;

    const stepSimulation = () => {
      simTick += 1;
      const mission = currentMissionRef.current;
      if (!mission) return;

      // Decay screen shake
      if (screenShakeRef.current > 0.15) {
        screenShakeRef.current *= 0.82;
      } else {
        screenShakeRef.current = 0;
      }

      // Physics Step for In-Flight Probe
      if (probeStateRef.current && probeStateRef.current.status === 'in_flight') {
        const missionMechanics = {
          bonusStars: mission.bonusStars,
          wormholes: mission.wormholes,
        };
        const nextProbe = stepPhysics(
          probeStateRef.current,
          mission.planets,
          mission.target,
          1.0,
          undefined,
          missionMechanics
        );
        probeStateRef.current = nextProbe;

        // Bonus Data Star pickups (+500 pts banked on portal entry)
        if (nextProbe.newStars && nextProbe.newStars.length > 0) {
          nextProbe.newStars.forEach((star) => {
            soundEngine.playStarCollect();
            spawnExplosion(star.x, star.y, '#fde047', 16);
            floatingAlertsRef.current.push({
              text: `+${star.bonus || 500} PTS`,
              x: star.x,
              y: star.y - 10,
              life: 85,
              maxLife: 85,
              color: '#fde047',
            });
          });
        }

        // Wormhole traversal feedback
        if (nextProbe.newWarp) {
          soundEngine.playWormholeWarp();
          spawnExplosion(nextProbe.newWarp.from.x, nextProbe.newWarp.from.y, '#c084fc', 14);
          spawnExplosion(nextProbe.newWarp.to.x, nextProbe.newWarp.to.y, '#e879f9', 16);
          floatingAlertsRef.current.push({
            text: 'WARP FOLD',
            x: nextProbe.newWarp.to.x,
            y: nextProbe.newWarp.to.y - 14,
            life: 65,
            maxLife: 65,
            color: '#e879f9',
          });
        }

        // Check gravity assists / orbit bonuses earned this tick
        if (nextProbe.newAssists && nextProbe.newAssists.length > 0) {
          nextProbe.newAssists.forEach((assist) => {
            soundEngine.playOrbitBonus();
            const spawnX =
              assist.probeX !== undefined && assist.planetX !== undefined
                ? (assist.probeX + assist.planetX) / 2
                : assist.x;
            const spawnY =
              assist.probeY !== undefined && assist.planetY !== undefined
                ? (assist.probeY + assist.planetY) / 2
                : assist.y;
            floatingAlertsRef.current.push({
              text: '+250 ORBIT BONUS',
              x: spawnX,
              y: spawnY,
              life: 90,
              maxLife: 90,
            });
          });
        }

        // Off-screen distance, haptics, and smart substantial-escape reset glow
        const distOff = getOffscreenDistance(nextProbe.pos, CANVAS_WIDTH, CANVAS_HEIGHT);
        if (distOff > 15) {
          const norm = Math.min(1, Math.max(0, (distOff - 15) / 550));
          const vibrateInterval = 220 + norm * 880;
          const now = Date.now();
          if (now - lastVibrateRef.current >= vibrateInterval) {
            lastVibrateRef.current = now;
            try {
              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(15);
              }
            } catch (_) {}
          }
        } else {
          lastVibrateRef.current = 0;
        }

        // Check substantial off-screen escape every 6 ticks (synced with OFFSCREEN_INDICATOR_MARGIN = 18px)
        if (simTick % 6 === 0 && nextProbe.status === 'in_flight') {
          if (distOff > OFFSCREEN_INDICATOR_MARGIN && !isResetGlowingRef.current) {
            if (isSubstantiallyEscaping(nextProbe, mission.planets, CANVAS_WIDTH, CANVAS_HEIGHT)) {
              isResetGlowingRef.current = true;
              setIsResetGlowing(true);
            }
          } else if (distOff === 0 && isResetGlowingRef.current && !hasFlightTimedOutRef.current) {
            // Probe dipped back into viewport on its own — stop glowing reset
            isResetGlowingRef.current = false;
            setIsResetGlowing(false);
          }
        }

        // Outcome transitions
        if (nextProbe.status === 'success') {
          lastVibrateRef.current = 0;
          handlersRef.current.handleMissionSuccess(nextProbe);
        } else if (nextProbe.status === 'crashed') {
          lastVibrateRef.current = 0;
          handlersRef.current.handleMissionCrash(nextProbe);
        } else if (nextProbe.status === 'lost') {
          lastVibrateRef.current = 0;
          handlersRef.current.handleMissionLost(nextProbe);
        }
      }

      // Advance floating alerts at fixed 60Hz rate
      if (floatingAlertsRef.current.length > 0) {
        floatingAlertsRef.current = floatingAlertsRef.current.filter((fa) => {
          fa.y -= 0.5;
          fa.life -= 1;
          const maxLife = fa.maxLife || 90;
          fa.alpha = Math.max(0, fa.life / maxLife);
          return fa.life > 0;
        });
      }

      // Advance particles at fixed 60Hz rate
      if (particlesRef.current.length > 0) {
        particlesRef.current = particlesRef.current.filter((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.alpha -= p.decay;
          return p.alpha > 0;
        });
      }
    };

    const renderFrame = () => {
      const mission = currentMissionRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clear Canvas Background (Deep Space Void)
      ctx.fillStyle = '#060810';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      if (!mission) return;

      ctx.save();
      if (screenShakeRef.current > 0.2) {
        const sx = (Math.random() - 0.5) * screenShakeRef.current * 2;
        const sy = (Math.random() - 0.5) * screenShakeRef.current * 2;
        ctx.translate(sx, sy);
      }

      // 1. Spacetime Gravitational Curvature Grid
      renderGravitationalGrid(
        ctx,
        CANVAS_WIDTH,
        CANVAS_HEIGHT,
        mission.planets,
        simTick,
        currentThemeRef.current
      );

      // 2. Planets & Celestial Bodies (including Repulsor cores)
      renderPlanets(ctx, mission.planets, simTick);

      // 2b. Paired Wormholes & Optional Bonus Data Stars
      renderWormholes(ctx, mission.wormholes, simTick);
      renderBonusStars(
        ctx,
        mission.bonusStars,
        probeStateRef.current?.collectedStars,
        simTick
      );

      // 3. Target Portal Beacon
      renderTarget(ctx, mission.target, simTick, currentThemeRef.current);

      // 4. Previous Attempt Ghost Trail (visible while ready/aiming)
      if (lastShotRef.current && probeStateRef.current?.status === 'ready') {
        renderGhostShot(ctx, mission.launcher, lastShotRef.current, currentThemeRef.current);
      }

      // 5. Launch Pad Base
      renderLauncherBase(ctx, mission.launcher, isDraggingRef.current, currentThemeRef.current);

      // 5b. Level 1 Tutorial Guide (shown on round 1 before first launch)
      if (
        currentMissionIdxRef.current === 0 &&
        missionAttemptsRef.current === 0 &&
        probeStateRef.current?.status === 'ready' &&
        !isDraggingRef.current
      ) {
        renderTutorialGuide(ctx, mission.launcher, simTick, currentThemeRef.current);
      }

      // 6. Slingshot Aim Arc, Relative Pull Band, Telemetry & Predictive Trajectory
      if (
        isDraggingRef.current &&
        dragStartRef.current &&
        dragCurrentRef.current &&
        probeStateRef.current?.status === 'ready'
      ) {
        const launchVel = calculateLaunchVelocity(
          dragStartRef.current,
          dragCurrentRef.current,
          MAX_DRAG_RADIUS,
          LAUNCH_SPEED_FACTOR
        );

        let trajectory = null;
        const isScan = telemetryScanActiveRef.current;
        if (launchVel.active) {
          trajectory = calculateTrajectory(
            mission.launcher,
            { x: launchVel.vx, y: launchVel.vy },
            mission.planets,
            null,
            isScan ? 68 : 22,
            1.0,
            isScan ? 360 : 150,
            { wormholes: mission.wormholes }
          );
        }

        renderSlingshotAim(
          ctx,
          mission.launcher,
          dragCurrentRef.current,
          trajectory,
          launchVel,
          currentThemeRef.current,
          dragStartRef.current,
          isScan
        );
      }

      // 7. Probe Ship & Neon Orbit Trail
      if (probeStateRef.current && probeStateRef.current.status !== 'success') {
        renderProbe(ctx, probeStateRef.current, simTick, currentThemeRef.current);
      }

      // 7b. Off-Screen Edge Indicator
      if (probeStateRef.current && probeStateRef.current.status === 'in_flight') {
        renderOffscreenIndicator(
          ctx,
          probeStateRef.current.pos,
          CANVAS_WIDTH,
          CANVAS_HEIGHT,
          currentThemeRef.current
        );
      }

      // 7c. Floating Orbit / Star / Warp Alerts
      if (floatingAlertsRef.current.length > 0) {
        ctx.save();
        floatingAlertsRef.current.forEach((fa) => {
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const alertColor = fa.color || currentThemeRef.current?.accentColor || '#38bdf8';
          ctx.shadowColor = fa.color || currentThemeRef.current?.shadowColor || '#38bdf8';
          ctx.shadowBlur = 8;
          ctx.fillStyle = alertColor;
          ctx.globalAlpha = fa.alpha;
          ctx.fillText(fa.text, fa.x, fa.y);
        });
        ctx.restore();
      }

      // 8. Particle Explosions & Warp Bursts
      if (particlesRef.current.length > 0) {
        ctx.save();
        particlesRef.current.forEach((p) => {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fill();
        });
        ctx.restore();
      }

      ctx.restore();
    };

    const renderLoop = (timestamp) => {
      const elapsed = Math.min(Math.max(0, timestamp - lastTimestamp), 50);
      lastTimestamp = timestamp;
      accumulator += elapsed;

      let steps = 0;
      while (accumulator >= FIXED_STEP_MS && steps < 4) {
        stepSimulation();
        accumulator -= FIXED_STEP_MS;
        steps += 1;
      }

      renderFrame();
      animationId = requestAnimationFrame(renderLoop);
    };

    animationId = requestAnimationFrame(renderLoop);
    animFrameRef.current = animationId;

    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [gameState]);

  // Convert client pointer event to logical 400x480 canvas coordinates
  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    if (!canvas || !e) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    if (e.clientX === undefined || e.clientY === undefined) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };

  // Unified Pointer Event Handlers (Drag-Anywhere Relative Slingshot)
  const handlePointerDown = (e) => {
    if (isDraggingRef.current) return;
    if (gameState !== 'playing') return;
    if (!probeStateRef.current || probeStateRef.current.status !== 'ready') return;
    const mission = currentMissionRef.current;
    if (!mission) return;

    const coords = getCanvasCoords(e);
    if (!coords) return;

    const distToLauncher = Math.hypot(
      coords.x - mission.launcher.x,
      coords.y - mission.launcher.y
    );

    isDraggingRef.current = true;
    // Direct anchor if grabbing near the pad; relative anchor if touching anywhere else on canvas
    dragStartRef.current =
      distToLauncher <= 36 ? { ...mission.launcher } : { ...coords };
    dragCurrentRef.current = { ...coords };
    lastTensionBucketRef.current = 0;
    soundEngine.playTap();

    if (e.currentTarget?.setPointerCapture && e.pointerId !== undefined) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current || !dragStartRef.current) return;
    const coords = getCanvasCoords(e);
    if (!coords) return;
    dragCurrentRef.current = coords;

    const vel = calculateLaunchVelocity(
      dragStartRef.current,
      coords,
      MAX_DRAG_RADIUS,
      LAUNCH_SPEED_FACTOR
    );
    const bucket = Math.floor((vel.power || 0) * 10);
    if (vel.active && bucket !== lastTensionBucketRef.current) {
      lastTensionBucketRef.current = bucket;
      soundEngine.playSlingshotTension(vel.power);
    }
  };

  const handlePointerUp = useCallback((e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    if (e?.currentTarget?.releasePointerCapture && e?.pointerId !== undefined) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }

    if (e) {
      const coords = getCanvasCoords(e);
      if (coords) {
        dragCurrentRef.current = coords;
      }
    }

    const mission = currentMissionRef.current;
    const anchor = dragStartRef.current;
    const current = dragCurrentRef.current;

    dragStartRef.current = null;
    dragCurrentRef.current = null;

    if (!mission || !anchor || !current) return;

    const launchVel = calculateLaunchVelocity(
      anchor,
      current,
      MAX_DRAG_RADIUS,
      LAUNCH_SPEED_FACTOR
    );

    if (launchVel.active && launchVel.power > 0.08) {
      soundEngine.playProbeLaunch(launchVel.power);
      // Consume Telemetry Scan on probe launch
      if (telemetryScanActiveRef.current) {
        setTelemetryScanActive(false);
        telemetryScanActiveRef.current = false;
      }
      setTotalProbesUsed((p) => p + 1);
      totalProbesUsedRef.current += 1;
      setMissionAttempts((a) => a + 1);
      missionAttemptsRef.current += 1;

      activeLaunchMetaRef.current = {
        angle: launchVel.angle,
        pullDist: launchVel.pullDist,
        powerPct: launchVel.powerPct,
        angleDeg: launchVel.angleDeg,
      };

      probeStateRef.current = {
        pos: { ...mission.launcher },
        vel: { x: launchVel.vx, y: launchVel.vy },
        radius: 5,
        trail: [{ ...mission.launcher }],
        status: 'in_flight',
      };

      setStatusBanner(null);

      // Fallback 10s glow timer for trapped stable circular orbits
      setIsResetGlowing(false);
      isResetGlowingRef.current = false;
      hasFlightTimedOutRef.current = false;
      clearTimeout(flightTimeoutRef.current);
      flightTimeoutRef.current = setTimeout(() => {
        if (probeStateRef.current?.status === 'in_flight') {
          hasFlightTimedOutRef.current = true;
          isResetGlowingRef.current = true;
          setIsResetGlowing(true);
        }
      }, 10000);
    }
  }, []);

  // Window pointer listeners for drags leaving canvas bounds
  useEffect(() => {
    const onWinMove = (e) => {
      if (!isDraggingRef.current) return;
      const coords = getCanvasCoords(e);
      if (coords) {
        dragCurrentRef.current = coords;
      }
    };
    const onWinUp = (e) => {
      if (!isDraggingRef.current) return;
      handlePointerUp(e);
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);

    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [handlePointerUp]);

  // Manual launcher abort / reset button
  const handleAbortFlight = () => {
    clearTimeout(flightTimeoutRef.current);
    setIsResetGlowing(false);
    isResetGlowingRef.current = false;
    hasFlightTimedOutRef.current = false;
    if (probeStateRef.current?.status === 'in_flight') {
      recordGhostFromProbe(probeStateRef.current);
      soundEngine.playTap();
      clearTimeout(resetTimerRef.current);
      resetProbeToLauncher();
      setStatusBanner({
        text: `Probe #${missionAttemptsRef.current} recalled. Adjust & relaunch.`,
        type: 'info',
      });
    } else {
      soundEngine.playTap();
      resetProbeToLauncher();
      setStatusBanner({ text: 'Probe ready at launch pad', type: 'info' });
    }
  };

  // End Infinite run voluntarily to view Scorecard & Share
  const handleEndInfiniteRun = () => {
    soundEngine.playTap();
    finishGameSession(missionHistoryRef.current.some((m) => m.success));
  };

  // Helper to compute remaining hours/minutes until next daily seed
  const getTimeUntilMidnightUTC = () => {
    const now = new Date();
    const midnight = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
    );
    const diffMs = Math.max(0, midnight.getTime() - now.getTime());
    const hours = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return `${hours}h ${mins}m`;
  };

  // Rating and Rank calculation based on efficiency and mode
  const getRating = () => {
    const successCount = missionHistory.filter((h) => h.success).length;
    if (mode === 'infinite') {
      return evaluateInfiniteRating(successCount, totalProbesUsed);
    }

    if (successCount === TOTAL_MISSIONS && totalProbesUsed === TOTAL_MISSIONS) {
      return { title: 'Cosmic Commander', color: 'text-amber-400', badge: 'SSS' };
    }
    if (successCount === TOTAL_MISSIONS && totalProbesUsed <= 7) {
      return { title: 'Orbital Officer', color: 'text-sky-400', badge: 'S' };
    }
    if (successCount === TOTAL_MISSIONS && totalProbesUsed <= 12) {
      return { title: 'Space Specialist', color: 'text-emerald-400', badge: 'A' };
    }
    if (successCount === TOTAL_MISSIONS && totalProbesUsed <= 20) {
      return { title: 'Novice Navigator', color: 'text-cyan-400', badge: 'B' };
    }
    if (successCount === TOTAL_MISSIONS) {
      return { title: 'Collision Cadet', color: 'text-slate-400', badge: 'C' };
    }
    return { title: 'Space Debris', color: 'text-slate-500', badge: 'D' };
  };

  // Share score card
  const handleShare = async () => {
    soundEngine.playTap();
    const seedForChallenge =
      mode === 'challenge' && activeChallenge?.seed
        ? activeChallenge.seed
        : getDailySeed(activeDateKey);
    const challenge = encodeChallenge('orbitdrop', seedForChallenge, score, totalProbesUsed);
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://minty.red';
    const challengeUrl = `${origin}/orbitdrop?c=${challenge}`;

    const dateStr = activeDateKey || getTodayKey();
    const puzzleNum = getDailyPuzzleNumber(dateStr);
    const headerTag =
      mode === 'infinite'
        ? 'INFINITE'
        : puzzleNum
        ? `#${puzzleNum}`
        : `#${dateStr}`;
    const rating = getRating();
    const totalSlingshots = missionHistory.reduce(
      (acc, m) => acc + (m.slingshotBonus > 0 ? Math.round(m.slingshotBonus / 250) : 0),
      0
    );
    const totalStars = missionHistory.reduce(
      (acc, m) => acc + (m.starBonus > 0 ? Math.round(m.starBonus / 500) : 0),
      0
    );

    const emojiGrid = missionHistory
      .map((m) => {
        if (!m.success) return '🟥';
        if (m.attempts === 1) return '🟩';
        if (m.attempts <= 3) return '🟨';
        if (m.attempts <= 9) return '🟧';
        return '🟥';
      })
      .join(' ');

    const extras = [
      totalStars > 0 ? `${totalStars}★` : null,
      totalSlingshots > 0 ? `${totalSlingshots} Orbits` : null,
    ]
      .filter(Boolean)
      .join(' • ');

    const clearedSectors = missionHistory.filter((m) => m.success).length;
    const avgProbesLabel =
      clearedSectors > 0 ? `${(totalProbesUsed / clearedSectors).toFixed(1)}p/sector` : '';
    const missionLine =
      mode === 'infinite'
        ? `${clearedSectors} Sectors • ${totalProbesUsed} Probes${avgProbesLabel ? ` (${avgProbesLabel})` : ''}${extras ? ` • ${extras}` : ''}`
        : `${totalProbesUsed} Probes (Par ${PAR_PROBES})${extras ? ` • ${extras}` : ''}`;

    const lines = [
      `🪐 ORBITDROP ${headerTag} ⚡ minty.red`,
      `${rating.badge} • ${rating.title} (${score.toLocaleString()} pts)`,
      missionLine,
      emojiGrid,
    ];

    if (stats.currentStreak > 1 && mode === 'daily') {
      lines.push(`🔥 ${stats.currentStreak} Day Streak`);
    }

    lines.push(`Beat my trajectory 👉 ${challengeUrl}`);
    const text = lines.join('\n');

    const result = await shareResult({
      gameTitle: 'OrbitDrop',
      score,
      total: mode === 'infinite' ? missionHistory.length : TOTAL_MISSIONS,
      timeSeconds: totalProbesUsed,
      streak: stats.currentStreak,
      history: missionHistory.map((m) => ({ correct: m.success })),
      challengeCode: challenge,
      customText: text,
    });

    if (result.success) {
      setShareNotice(
        result.method === 'native' ? 'Flight log shared!' : 'Score card copied to clipboard!'
      );
      setTimeout(() => setShareNotice(null), 3000);
    }
  };

  // Generate 1v1 challenge link (uses current daily/challenge seed so friend plays the exact same 5 missions)
  const handleCreateChallenge = async () => {
    soundEngine.playTap();
    const challengeSeed =
      mode === 'challenge' && activeChallenge?.seed
        ? activeChallenge.seed
        : getDailySeed(activeDateKey);
    const code = encodeChallenge('orbitdrop', challengeSeed, score, totalProbesUsed);
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://minty.red';
    const challengeUrl = `${origin}/orbitdrop?c=${code}`;
    const copied = await copyShareText(
      `🪐 OrbitDrop 1v1 Challenge: Can you beat ${score.toLocaleString()} pts (${totalProbesUsed} probes) on the exact same 5 orbits? 👉 ${challengeUrl}`
    );
    if (copied) {
      setChallengeLinkCopied(true);
      setTimeout(() => setChallengeLinkCopied(false), 3000);
    }
  };

  // Share or download 1200x630 Flight Path Art Card showing actual winning trajectories
  const handleShareFlightCard = async () => {
    soundEngine.playTap();
    const dateStr = activeDateKey || getTodayKey();
    const puzzleNum = getDailyPuzzleNumber(dateStr);
    const puzzleLabel =
      mode === 'infinite'
        ? 'INFINITE'
        : puzzleNum
        ? `#${puzzleNum}`
        : `#${dateStr}`;
    const rating = getRating();

    const result = await shareOrDownloadFlightCard(
      {
        puzzleLabel,
        score,
        totalProbesUsed,
        parProbes: PAR_PROBES,
        rankBadge: rating.badge,
        rankTitle: rating.title,
        streak: stats.currentStreak,
        missionHistory,
        theme: currentTheme,
        dailyStats: dailyGlobalStats,
      },
      `orbitdrop-${dateStr}.png`
    );

    if (result.success) {
      setShareNotice(
        result.method === 'native-image'
          ? 'Flight Path Card shared!'
          : 'Flight Path Card saved as PNG!'
      );
      setTimeout(() => setShareNotice(null), 3000);
    }
  };

  // Equip a theme (Arcade Pass holders unlock all themes immediately!)
  const handleEquipTheme = (themeId) => {
    const targetTheme = ORBIT_THEMES[themeId];
    if (!targetTheme) {
      soundEngine.playWrong();
      return;
    }

    const isDev = isDevMode || isDevSite();
    const isUnlocked =
      isPassHolder ||
      isDev ||
      themeId === 'default' ||
      customization.unlockedThemes?.includes(themeId);
    if (!isUnlocked) {
      soundEngine.playWrong();
      return;
    }

    soundEngine.playTap();
    const updated = {
      ...customization,
      activeTheme: themeId,
      unlockedThemes: isDev
        ? Object.keys(ORBIT_THEMES)
        : customization.unlockedThemes || ['default'],
    };
    setCustomization(updated);
    try {
      localStorage.setItem('bobby_orbitdrop_customization', JSON.stringify(updated));
    } catch (_) {}
  };

  const clearedCount = missionHistory.filter((m) => m.success).length;
  const isFullVictory =
    mode === 'infinite' ? clearedCount > 0 : clearedCount === TOTAL_MISSIONS;

  const isFlawless =
    isFullVictory &&
    (mode === 'daily' || mode === 'challenge') &&
    missionHistory.length === TOTAL_MISSIONS &&
    missionHistory.every((m) => m.bullseye);

  // Accurate, truthful hit-rate metric across both Daily and Infinite modes
  const hitRatePct =
    totalProbesUsed > 0 ? Math.min(100, Math.round((clearedCount / totalProbesUsed) * 100)) : 0;

  // Challenge verdict calculation
  const challengeOutcome =
    mode === 'challenge' && activeChallenge
      ? score > activeChallenge.challengerScore ||
        (score === activeChallenge.challengerScore &&
          totalProbesUsed < activeChallenge.challengerTime)
        ? 'win'
        : score === activeChallenge.challengerScore &&
          totalProbesUsed === activeChallenge.challengerTime
        ? 'tie'
        : 'loss'
      : null;

  const todayPuzzleNum = getDailyPuzzleNumber(activeDateKey || getTodayKey());

  return (
    <div
      className="w-full min-h-[100dvh] font-sans antialiased text-slate-100 flex flex-col items-center transition-colors duration-500 relative overflow-x-hidden"
      style={{
        backgroundColor: '#07090e',
        backgroundImage: `radial-gradient(circle at 50% 10%, ${currentTheme.menuBgTint || 'rgba(56, 189, 248, 0.14)'} 0%, transparent 62%)`,
      }}
    >
      <ConfettiCanvas active={showConfetti} />

      {/* Sleek Glassmorphic Theme Unlock Toast (Compact & Actionable) */}
      {ENABLE_CUSTOM_THEMES && unlockToast && (
        <div
          role="status"
          className="fixed top-14 z-50 left-1/2 -translate-x-1/2 max-w-[92vw] sm:max-w-sm px-3 py-2 rounded-full bg-slate-950/92 backdrop-blur-md text-white flex items-center gap-2.5 shadow-xl animate-in fade-in slide-in-from-top-3 duration-200"
          style={{
            border: `1px solid ${unlockToast.accentColor}70`,
            boxShadow: `0 8px 24px -6px ${unlockToast.shadowColor}55`,
          }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: unlockToast.probeColor,
              boxShadow: `0 0 8px ${unlockToast.probeColor}`,
            }}
          />
          <div className="text-xs font-semibold text-slate-100 truncate">
            <span className="text-slate-400 font-medium">Unlocked </span>
            <span className="font-bold text-white">{unlockToast.name}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              handleEquipTheme(unlockToast.id);
              setUnlockToast(null);
            }}
            className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-slate-950 shrink-0 transition-transform active:scale-95"
            style={{ backgroundColor: unlockToast.probeColor }}
          >
            Equip
          </button>
          <button
            type="button"
            onClick={() => setUnlockToast(null)}
            className="p-0.5 rounded-full text-slate-400 hover:text-white transition-colors shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Top Navigation */}
      <NavBar
        title="OrbitDrop"
        subtitle={
          isDevMode || isDevSite()
            ? 'DEV MODE • Gravity Slingshot'
            : todayPuzzleNum && mode === 'daily' && !activeDateKey
            ? `Daily #${todayPuzzleNum} • Gravity Slingshot`
            : 'Micro-Gravity Slingshot'
        }
        streak={stats.currentStreak}
        onHome={onHome}
      />

      <div className="w-full max-w-md mx-auto px-4 py-2 flex flex-col flex-1 pb-8">
        {/* --- INSTANT PLAY: PLAYING STATE --- */}
        {gameState === 'playing' && (
          <div className="flex-1 flex flex-col space-y-2">
            {/* Compact Mode Switcher & Utility Strip */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {/* Mode Segmented Control */}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'daily' && !activeDateKey && gameState === 'playing') return;
                    handleLaunchDaily(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                    mode === 'daily' || mode === 'challenge'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Flame
                    className="w-3 h-3"
                    style={
                      mode === 'daily' || mode === 'challenge'
                        ? { color: currentTheme.accentColor }
                        : undefined
                    }
                  />
                  <span>
                    {activeDateKey
                      ? activeDateKey.slice(5)
                      : todayPuzzleNum
                      ? `Daily #${todayPuzzleNum}`
                      : 'Daily'}
                  </span>
                  {stats.todayCompleted && !activeDateKey && mode !== 'challenge' && (
                    <Check className="w-3 h-3 text-emerald-400 stroke-[3]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'infinite' && gameState === 'playing') return;
                    handleLaunchInfinite();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                    mode === 'infinite'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <InfinityIcon
                    className="w-3 h-3"
                    style={mode === 'infinite' ? { color: currentTheme.accentColor } : undefined}
                  />
                  <span>Infinite</span>
                </button>
              </div>

              {/* Compact Utility Buttons: Archive & Themes */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setShowArchive(true);
                  }}
                  className="px-2 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-all active:scale-95"
                  title="Daily Archive"
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Archive</span>
                </button>

                {ENABLE_CUSTOM_THEMES && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      setShowSettings(true);
                    }}
                    className="px-2 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-all active:scale-95"
                    title="Orbital Themes & Skins"
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: currentTheme.probeColor }} />
                    <span className="hidden sm:inline">Themes</span>
                  </button>
                )}
              </div>
            </div>

            {/* Active 1v1 Challenge Banner */}
            {mode === 'challenge' && activeChallenge && (
              <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5 font-bold text-amber-300">
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span>1v1 Challenge</span>
                </div>
                <div className="font-mono text-amber-200 font-semibold">
                  Beat {activeChallenge.challengerScore.toLocaleString()} pts ({activeChallenge.challengerTime}p)
                </div>
              </div>
            )}

            {/* Mission & Session Status Bar */}
            <div className="flex items-center justify-between px-1 py-0.5 text-xs">
              <button
                type="button"
                onClick={handleTitleTap}
                className="flex items-center gap-1.5 text-left select-none"
                title="Tap 5 times to toggle Dev Mode"
              >
                <span className="font-mono text-slate-300 font-bold uppercase text-[11px]">
                  {mode === 'infinite'
                    ? `SECTOR ${currentMissionIdx + 1}`
                    : `MISSION ${currentMissionIdx + 1}/${TOTAL_MISSIONS}`}
                </span>
              </button>

              {/* Probe Efficiency Counter */}
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900 border transition-colors"
                style={{ borderColor: `${currentTheme.accentColor}44` }}
              >
                <Orbit className="w-3.5 h-3.5" style={{ color: currentTheme.accentColor }} />
                <span className="text-[10px] uppercase font-bold text-slate-400">Shot:</span>
                <span
                  className="font-mono font-black text-xs"
                  style={{ color: currentTheme.accentColor }}
                >
                  {missionAttempts + (probeStateRef.current?.status === 'in_flight' ? 0 : 1)}
                </span>
                <span className="text-[10px] text-slate-500 font-semibold">
                  • Total:{' '}
                  <span
                    className="font-mono font-bold"
                    style={{ color: currentTheme.accentColor }}
                  >
                    {totalProbesUsed}
                  </span>
                  {mode !== 'infinite' && (
                    <span className="text-slate-600">/{PAR_PROBES}</span>
                  )}
                </span>
              </div>

              {/* Current Score */}
              <div className="text-right">
                <div className="text-[9px] uppercase text-slate-500 font-semibold leading-none">
                  Score
                </div>
                <div
                  className="font-mono font-black text-sm leading-tight"
                  style={{ color: currentTheme.accentColor }}
                >
                  {score.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Interactive HTML5 Canvas Viewport (HiDPI Retina + Drag-Anywhere) */}
            <div
              className="relative w-full aspect-[400/480] rounded-3xl overflow-hidden bg-[#060810] select-none touch-none transition-all duration-500"
              style={{
                border: `2px solid ${currentTheme.frameBorder || 'rgba(56, 189, 248, 0.45)'}`,
                boxShadow: `0 0 28px ${currentTheme.frameGlow || 'rgba(14, 165, 233, 0.25)'}`,
              }}
            >
              <canvas
                ref={canvasRef}
                className="w-full h-full block cursor-crosshair touch-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              />

              {/* Floating Mission Banner HUD */}
              {statusBanner && (
                <div className="absolute top-3 inset-x-3 pointer-events-none flex justify-center">
                  <div
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold tracking-wide backdrop-blur border shadow-lg animate-in fade-in duration-200 flex items-center gap-2 whitespace-nowrap ${
                      statusBanner.type === 'success'
                        ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                        : statusBanner.type === 'crash'
                        ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                        : 'bg-slate-900/70 border-slate-700/60 text-slate-200'
                    }`}
                    style={
                      statusBanner.type === 'info'
                        ? {
                            borderColor: `${currentTheme.accentColor}66`,
                            boxShadow: `0 0 16px ${currentTheme.shadowColor}33`,
                          }
                        : undefined
                    }
                  >
                    <span>{statusBanner.text}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Controls Bar */}
            <div className="flex items-center justify-between pt-0.5 px-1">
              {/* Mission Progress Indicators */}
              <div className="flex items-center gap-1.5">
                {mode !== 'infinite' ? (
                  Array.from({ length: TOTAL_MISSIONS }).map((_, i) => {
                    const hist = missionHistory[i];
                    let dotClass = 'border-slate-700 bg-slate-900 text-slate-600';
                    if (hist) {
                      dotClass = hist.bullseye
                        ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                        : hist.success
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400'
                        : 'border-rose-500 bg-rose-500/20 text-rose-400';
                    } else if (i === currentMissionIdx) {
                      dotClass = 'border-sky-400 bg-sky-400/20 text-sky-400 animate-pulse';
                    }
                    return (
                      <div
                        key={i}
                        className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-mono font-bold transition-all ${dotClass}`}
                      >
                        {hist?.success ? '✓' : i + 1}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-mono font-bold"
                      style={{ color: currentTheme.accentColor }}
                    >
                      Cleared: {clearedCount}
                    </span>
                    {clearedCount > 0 && (
                      <button
                        type="button"
                        onClick={handleEndInfiniteRun}
                        className="px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 hover:text-white transition-colors"
                      >
                        Finish Run
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Controls Right: Optional Telemetry Scan (after 2+ tries) + Reset Probe */}
              <div className="flex items-center gap-1.5 shrink-0">
                {missionAttempts >= 2 && (
                  <button
                    type="button"
                    onClick={handleRequestTelemetryScan}
                    disabled={telemetryScanActive}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all active:scale-95 ${
                      telemetryScanActive
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                        : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/35 hover:border-amber-400/60'
                    }`}
                    title={
                      isPassHolder || isUnlimitedMode || freeScansUsedToday < 1
                        ? 'Preview 2.5× extended trajectory for next shot'
                        : 'Unlock extended 2.5× trajectory scan'
                    }
                  >
                    <Radar className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {telemetryScanActive
                        ? '2.5× Ready'
                        : !isPassHolder && !isUnlimitedMode && !isDevMode && freeScansUsedToday < 1
                        ? 'Free Scan'
                        : 'Scan Arc'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleAbortFlight}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 transition-all active:scale-95 ${
                    isResetGlowing
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.55)] animate-pulse hover:bg-amber-500/30 hover:text-amber-200'
                      : 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <RotateCcw className={`w-3.5 h-3.5 shrink-0 ${isResetGlowing ? 'text-amber-400' : ''}`} />
                  <span>{missionAttempts >= 2 ? 'Reset' : 'Reset Probe'}</span>
                </button>
              </div>
            </div>

            {/* Post-Warp Checkpoint Subtle Note */}
            {checkpointNotice && !isPassHolder && (
              <div className="px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-400 animate-in fade-in duration-200">
                <span className="truncate">
                  Checkpoint cleared ·{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCheckpointNotice(false);
                      openPassModal('plans', 'Arcade Pass skips Warp Checkpoints permanently & removes all ads.');
                    }}
                    className="text-amber-300 hover:text-amber-200 underline underline-offset-2 font-semibold"
                  >
                    Arcade Pass skips checkpoints permanently
                  </button>
                </span>
                <button
                  type="button"
                  onClick={() => setCheckpointNotice(false)}
                  className="text-slate-500 hover:text-white shrink-0"
                  aria-label="Dismiss"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Subtle Mission Brief Line */}
            {activeMission?.brief && (
              <p className="text-[11px] text-slate-400 text-center px-2 pt-0.5 leading-snug">
                {activeMission.brief}
              </p>
            )}
          </div>
        )}

        {/* --- GAME OVER / SCORECARD STATE --- */}
        {gameState === 'gameover' && (
          <div className="flex-1 flex flex-col justify-center space-y-3.5 text-center animate-in zoom-in-95 duration-300 pt-1">
            {/* Header Title */}
            <div className="space-y-1">
              <span
                className={`text-[10px] uppercase font-black tracking-widest ${
                  isFullVictory ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {mode === 'challenge'
                  ? '1v1 Orbital Duel Complete'
                  : mode === 'infinite'
                  ? 'Infinite Patrol Logged'
                  : activeDateKey
                  ? `Archive ${activeDateKey} Complete`
                  : todayPuzzleNum
                  ? `Daily Expedition #${todayPuzzleNum} Complete`
                  : 'Expedition Complete'}
              </span>
              <p
                className={`text-sm font-bold ${
                  isFullVictory ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                Rating: <span className={getRating().color}>{getRating().badge}</span>
              </p>
              <h2 className={`text-3xl font-black uppercase tracking-tight ${getRating().color}`}>
                {getRating().title}
              </h2>
              {mode === 'infinite' && (
                <p className="text-[11px] text-slate-400 font-medium">
                  {getRating().nextHint
                    ? `${hitRatePct}% hit rate • ${getRating().nextHint}`
                    : `Deep Space Mastery • ${hitRatePct}% hit rate`}
                </p>
              )}
            </div>

            {/* 1v1 Challenge Verdict Card */}
            {mode === 'challenge' && activeChallenge && (
              <div
                className={`p-3 rounded-2xl border text-xs flex items-center justify-between ${
                  challengeOutcome === 'win'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : challengeOutcome === 'tie'
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>
                    {challengeOutcome === 'win'
                      ? 'Challenge Beaten!'
                      : challengeOutcome === 'tie'
                      ? 'Exact Tie!'
                      : 'Challenger Wins'}
                  </span>
                </div>
                <span className="font-mono font-bold">
                  You {score.toLocaleString()} vs {activeChallenge.challengerScore.toLocaleString()}
                </span>
              </div>
            )}

            {/* Live Global Daily Percentile Pill (when Cloudflare KV stats are live) */}
            {mode === 'daily' && !activeDateKey && dailyGlobalStats?.live && dailyGlobalStats.count >= 2 && (
              <div className="px-3 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-[11px] text-emerald-200">
                <div className="flex items-center gap-1.5 font-bold">
                  <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {dailyGlobalStats.percentile !== null
                      ? `Top ${Math.max(1, 100 - dailyGlobalStats.percentile)}% of pilots today`
                      : `${dailyGlobalStats.count.toLocaleString()} pilots today`}
                  </span>
                </div>
                <span className="font-mono text-emerald-300 font-semibold">
                  Avg {dailyGlobalStats.avgProbes}p
                </span>
              </div>
            )}

            {/* Scorecard Card */}
            <div className="p-4 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-3.5 shadow-xl">
              <div className="grid grid-cols-3 gap-2 divide-x divide-slate-800">
                <div>
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Score</div>
                  <div className="text-xl font-black text-white font-mono">
                    {score.toLocaleString()}
                  </div>
                </div>
                {mode === 'infinite' ? (
                  <>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">
                        Sectors
                      </div>
                      <div className="text-xl font-black text-sky-400 font-mono">
                        {clearedCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">
                        Avg / Sec
                      </div>
                      <div className="text-xl font-black text-emerald-400 font-mono">
                        {clearedCount > 0 ? `${(totalProbesUsed / clearedCount).toFixed(1)}p` : '—'}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Probes</div>
                      <div className="text-xl font-black text-sky-400 font-mono">
                        {totalProbesUsed}
                        <span className="text-xs text-slate-500 font-semibold">/{PAR_PROBES}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">
                        Hit Rate
                      </div>
                      <div className="text-xl font-black text-emerald-400 font-mono">
                        {hitRatePct}%
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Itemized Score Breakdown Receipt */}
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800/80 space-y-1.5 text-xs text-left">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Score Breakdown
                </div>
                <div className="space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between text-slate-300">
                    <span>{mode === 'infinite' ? 'Sector Points:' : 'Mission Points:'}</span>
                    <span>
                      {missionHistory
                        .reduce((acc, m) => acc + (m.parScore || 1000) + (m.accuracyBonus || 0), 0)
                        .toLocaleString()}{' '}
                      pts
                    </span>
                  </div>
                  {missionHistory.some((m) => m.slingshotBonus > 0) && (
                    <div className="flex justify-between text-cyan-400">
                      <span>Orbit Bonuses:</span>
                      <span>
                        +
                        {missionHistory
                          .reduce((acc, m) => acc + (m.slingshotBonus || 0), 0)
                          .toLocaleString()}{' '}
                        pts
                      </span>
                    </div>
                  )}
                  {missionHistory.some((m) => m.starBonus > 0) && (
                    <div className="flex justify-between text-amber-300">
                      <span>Data Star Bonuses:</span>
                      <span>
                        +
                        {missionHistory
                          .reduce((acc, m) => acc + (m.starBonus || 0), 0)
                          .toLocaleString()}{' '}
                        pts
                      </span>
                    </div>
                  )}
                  {(mode === 'daily' || mode === 'challenge') && isFullVictory && (
                    <div className="flex justify-between text-sky-400">
                      <span>Launch Efficiency ({totalProbesUsed} probes):</span>
                      <span>+{calcEfficiencyBonus(totalProbesUsed).toLocaleString()} pts</span>
                    </div>
                  )}
                  {isFlawless && (
                    <div className="flex justify-between text-amber-400 font-bold">
                      <span>Flawless 5/5 Ace:</span>
                      <span>+{FLAWLESS_BONUS.toLocaleString()} pts</span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-slate-800 flex justify-between font-bold text-white text-xs">
                    <span>Final Score:</span>
                    <span className="text-amber-300">{score.toLocaleString()} pts</span>
                  </div>
                </div>
              </div>

              {/* Flawless 100% Ace Bonus Badge */}
              {isFlawless && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center justify-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Flawless 5/5 Ace: +{FLAWLESS_BONUS.toLocaleString()} pts!</span>
                </div>
              )}

              {/* Mission/Sector Attempt Log (Un-truncated for Infinite Mode) */}
              {missionHistory.length > 0 && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 tracking-wider px-1">
                    <span>{mode === 'infinite' ? `Sectors Log (${missionHistory.length}):` : 'Missions Log:'}</span>
                    {mode === 'daily' && !activeDateKey && (
                      <span className="text-slate-500 font-mono normal-case">
                        Next daily in {getTimeUntilMidnightUTC()}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {missionHistory.map((m, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-xl bg-slate-950 border border-slate-800/80 flex flex-col items-center justify-center text-center"
                      >
                        <span className="text-[9px] text-slate-500 font-semibold">#{i + 1}</span>
                        <span className="text-base my-0.5">
                          {m.bullseye ? (
                            <Star className="size-4 text-amber-400" />
                          ) : (
                            <Check className="size-4 text-sky-400" />
                          )}
                        </span>
                        <span
                          className={`text-[9px] font-mono font-bold ${
                            m.bullseye ? 'text-amber-400' : 'text-sky-400'
                          }`}
                        >
                          {m.attempts === 1 ? 'Ace!' : `${m.attempts} tries`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="py-3 px-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs tracking-wide shadow-lg shadow-sky-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share Score</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareFlightCard}
                  className="py-3 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-sky-300 border border-sky-500/35 font-bold text-xs tracking-wide active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Flight Art Card</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCreateChallenge}
                className="w-full py-2.5 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 font-bold text-xs tracking-wide active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>{challengeLinkCopied ? '1v1 Challenge Link Copied!' : 'Challenge a Friend (Exact Same 5 Orbits)'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                {mode === 'challenge' && activeChallenge ? (
                  <button
                    type="button"
                    onClick={() => initGameSession('challenge', null, activeChallenge)}
                    className="py-3 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Rematch Seed</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'daily' && !isDailyLocked) {
                        handleLaunchDaily(activeDateKey);
                      } else {
                        handleLaunchInfinite();
                      }
                    }}
                    className="py-3 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95"
                  >
                    {mode === 'daily' && !isDailyLocked ? (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        <span>Replay Daily</span>
                      </>
                    ) : (
                      <>
                        <InfinityIcon className="w-4 h-4 text-cyan-400" />
                        <span>{mode === 'infinite' ? 'New Infinite' : 'Play Infinite'}</span>
                      </>
                    )}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      setShowArchive(true);
                    }}
                    className="py-3 px-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs flex items-center justify-center gap-1 transition-all active:scale-95"
                    title="Daily Archive"
                  >
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span>Archive</span>
                  </button>

                  {ENABLE_CUSTOM_THEMES && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setShowSettings(true);
                      }}
                      className="py-3 px-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs flex items-center justify-center gap-1 transition-all active:scale-95"
                      title="Orbital Themes"
                    >
                      <Sparkles
                        className="w-3.5 h-3.5"
                        style={{ color: currentTheme.probeColor }}
                      />
                      <span>Themes</span>
                    </button>
                  )}
                </div>
              </div>

              {mode === 'challenge' && (
                <button
                  type="button"
                  onClick={() => handleLaunchDaily(null)}
                  className="w-full py-2.5 px-3 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Flame className="w-4 h-4" />
                  <span>Play Today&apos;s Daily Expedition</span>
                </button>
              )}

              {shareNotice && (
                <div className="text-xs text-emerald-400 font-semibold animate-in fade-in">
                  {shareNotice}
                </div>
              )}
            </div>

            {/* High-Intent Arcade Pass Callout (for free players on minty.red) */}
            {!isPassHolder && !isStandalone && !isItchHost && (
              <button
                type="button"
                onClick={() =>
                  openPassModal(
                    'plans',
                    'Go Ad-Free + Unlock Unlimited Infinite, Full Daily Archive & All 7 Orbital Themes'
                  )
                }
                className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-900 border border-amber-500/30 hover:border-amber-400/60 flex items-center justify-between gap-2 text-left transition-all active:scale-[0.99]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      Minty Arcade Pass
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Ad-Free • Unlimited Infinite • Archives • All 7 Themes
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono font-black text-amber-400 shrink-0">
                  $9.99/yr
                </span>
              </button>
            )}

            {/* Ad-Safe Higher-Yield Game Over Rectangle Ad */}
            <div className="pt-0.5">
              <AdBanner game="orbitdrop" format="rectangle" onSelectGame={onSelectGame} />
            </div>

            {/* Cross-Game Portfolio Retention */}
            {!isStandalone && !isItchHost && (
              <NextGameDrawer currentGameSlug="orbitdrop" onSelectGame={onSelectGame} />
            )}
          </div>
        )}

        {!isStandalone && !isItchHost && (
          <GameInfoFooter
            gameSlug="orbitdrop"
            onHome={onHome}
            onSelectGame={onSelectGame}
          />
        )}
      </div>

      {/* --- SKINS & CUSTOMIZATION MODAL --- */}
      {ENABLE_CUSTOM_THEMES && showSettings && (
        <div
          onClick={() => setShowSettings(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0c101a] border border-slate-800 p-5 space-y-4 shadow-2xl relative text-left"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-sky-400" />
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Orbital Themes &amp; Skins
                  </h3>
                  <div className="text-[10px] text-slate-400">
                    Unlock via daily streaks, Infinite sectors, or Arcade Pass
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(isDevMode || isDevSite()) && (
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-300 font-mono font-bold flex items-center justify-between gap-2">
                <span>⚡ DEV MODE: All skins unlocked</span>
                <button
                  type="button"
                  onClick={() => {
                    const sample = ORBIT_THEMES.synthwave;
                    soundEngine.playBullseye();
                    triggerUnlockToast(sample);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/40"
                >
                  Preview Toast
                </button>
              </div>
            )}

            <div className="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">
              {Object.values(ORBIT_THEMES).map((t) => {
                const isEquipped = customization.activeTheme === t.id;
                const isDev = isDevMode || isDevSite();
                const isUnlocked =
                  isPassHolder ||
                  isDev ||
                  t.id === 'default' ||
                  customization.unlockedThemes?.includes(t.id);

                return (
                  <div
                    key={t.id}
                    className={`p-3 rounded-2xl border transition-all ${
                      isEquipped
                        ? 'bg-sky-500/15 border-sky-400/60 shadow-md'
                        : isUnlocked
                        ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                        : 'bg-slate-950/60 border-slate-900/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-xl border flex items-center justify-center shadow-inner relative flex-shrink-0"
                          style={{
                            backgroundColor: '#060810',
                            borderColor: t.probeColor,
                            boxShadow: `0 0 10px ${t.shadowColor}`,
                          }}
                        >
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: t.probeColor }}
                          />
                          {!isUnlocked && (
                            <div className="absolute inset-0 bg-black/65 rounded-xl flex items-center justify-center">
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                            <span>{t.name}</span>
                            <span
                              className="text-[9px] px-1.5 py-0.5 rounded font-mono font-bold"
                              style={{
                                backgroundColor: `${t.accentColor}25`,
                                color: t.accentColor,
                              }}
                            >
                              {t.badge}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                            {t.description}
                          </div>
                          {!isUnlocked && (
                            <div className="text-[10px] text-amber-400 font-semibold flex items-center gap-1 mt-0.5">
                              <Lock className="w-2.5 h-2.5 flex-shrink-0" />
                              <span>
                                {t.unlockDesc} (
                                {t.unlockType === 'sector'
                                  ? `Best: ${customization.maxInfiniteSector || 0}/${t.unlockReq}`
                                  : `Streak: ${customization.maxStreak || 0}/${t.unlockReq}d`}
                                )
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex-shrink-0 pl-2">
                        {isEquipped ? (
                          <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 text-emerald-400 font-bold text-[10px] border border-emerald-500/30">
                            Equipped
                          </span>
                        ) : isUnlocked ? (
                          <button
                            type="button"
                            onClick={() => handleEquipTheme(t.id)}
                            className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-400 hover:text-white font-bold text-[10px] border border-slate-700 active:scale-95 transition-all"
                          >
                            Equip
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setShowSettings(false);
                              openPassModal('plans', `Unlock ${t.name} & all 7 themes instantly with the Arcade Pass`);
                            }}
                            className="px-2 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-[10px] border border-amber-500/30 flex items-center gap-1"
                          >
                            <Lock className="w-2.5 h-2.5" />
                            <span>Unlock</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs border border-slate-800 transition-all active:scale-95"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* One-Time Informative Modal: First Time Telemetry Scan Becomes Available */}
      {showTelemetryIntro && (
        <div
          onClick={() => setShowTelemetryIntro(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0c101a] border border-amber-500/40 p-5 space-y-4 shadow-2xl text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                  <Radar className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
                    New Tool Unlocked
                  </div>
                  <h3 className="text-base font-black text-white leading-tight">
                    Telemetry Scan
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTelemetryIntro(false)}
                className="p-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Stuck on a tricky gravity curve? <strong className="text-amber-300">Telemetry Scan</strong> projects a glowing golden <strong className="text-white">2.5× extended trajectory arc</strong> while you aim your next shot, letting you read deep multi-planet bends before launching.
            </p>

            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>Appears after <strong className="text-white">2+ tries</strong> so Shot-1 Bullseyes stay pure skill.</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>
                  {isPassHolder || isUnlimitedMode
                    ? 'Unlimited scans are active for you.'
                    : 'Includes 1 free scan every day (unlimited with Arcade Pass).'}
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setShowTelemetryIntro(false);
                  handleRequestTelemetryScan();
                }}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-[0.98] transition-all"
              >
                <Radar className="w-4 h-4" />
                <span>Try Telemetry Scan Now</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTelemetryIntro(false)}
                className="w-full py-2 rounded-xl text-slate-400 hover:text-white text-xs font-semibold transition-colors"
              >
                Got it, maybe later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Intentional "Warp Checkpoint" Milestone Framing Overlay (Infinite Mode) */}
      {warpCheckpoint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060810]/90 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-xs rounded-3xl bg-slate-950/95 border border-sky-500/40 p-6 text-center space-y-3 shadow-2xl">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/40 text-sky-400 mx-auto">
              <Orbit className="w-6 h-6 animate-spin" style={{ animationDuration: '3s' }} />
            </div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-sky-400">
              Warp Checkpoint
            </div>
            <h3 className="text-lg font-black text-white tracking-tight">
              Entering Deep Space
            </h3>
            <p className="text-xs text-slate-400">
              Recalibrating gravity wells for Sector {warpCheckpoint.nextSectorNumber}...
            </p>
          </div>
        </div>
      )}

      {/* Extra Infinite Run Choice Modal (Rewarded Ad vs Arcade Pass when H5 Ads active) */}
      {showInfiniteGateModal && (
        <div
          onClick={() => setShowInfiniteGateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0c101a] border border-slate-800 p-5 space-y-4 shadow-2xl text-center"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400">
                Infinite Sectors
              </span>
              <button
                type="button"
                onClick={() => setShowInfiniteGateModal(false)}
                className="p-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-white">Continue Into Deep Space?</h3>
              <p className="text-xs text-slate-400">
                You&apos;ve used today&apos;s free Infinite run. Watch a short ad for another run, or unlock unlimited play forever.
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleWatchAdForInfinite}
                className="w-full py-3 px-4 rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch Short Ad (+1 Infinite Run)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInfiniteGateModal(false);
                  openPassModal(
                    'plans',
                    'Unlock unlimited Infinite play, ad-free gaming, archives & all 7 themes.'
                  );
                }}
                className="w-full py-3 px-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Crown className="w-4 h-4 text-amber-400" />
                <span>Go Unlimited &amp; Ad-Free ($9.99/yr Pass)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Archive Picker Modal */}
      <GameArchivePicker
        gameSlug="orbitdrop"
        isOpen={showArchive}
        onClose={() => setShowArchive(false)}
        onSelectDate={(date) => {
          initGameSession('daily', date);
        }}
      />
    </div>
  );
}

export default OrbitDropGame;
