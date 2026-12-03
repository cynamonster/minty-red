import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FLAGS_DATASET,
  LAYOUT_METADATA,
  generateQuestion,
  generateGameRound,
  generateInfiniteFlagPool,
} from './datasets/flags';
import {
  ROUND_TIME_SECONDS,
  DAILY_ROUNDS,
  INFINITE_MAX_STRIKES,
  FAST_SOLVE_THRESHOLD_SECONDS,
  CLUE_COSTS,
  getDifficultyTierMeta,
  getVoyageNumber,
  getUtcCountdownParts,
  calculateRoundPoints,
  getFlagshipRating,
  formatFlagshipShareText,
  getDiscoveredFlagIds,
  recordDiscoveredFlags,
  getSavedDailyDispatch,
  saveDailyDispatch,
  getColorLabelsPref,
  setColorLabelsPref,
  bumpAndCheckFirstSession,
} from './utils/flagshipHelpers';
import {
  preloadFlag,
  FlagGraphic,
  SpyglassLensDisplay,
  LayoutSilhouetteIcon,
  ColorBreakdownBar,
  YardarmRigging,
  BourdonSteamStrip,
  FlagCodexModal,
} from './components/FlagshipVisuals';
import { GameContainer } from '../../shared/components/GameContainer';
import { AdBanner } from '../../shared/components/AdBanner';
import { NextGameDrawer } from '../../shared/components/NextGameDrawer';
import { DailyPercentileChart } from '../../shared/components/DailyPercentileChart';
import { GameArchivePicker } from '../../shared/components/GameArchivePicker';
import { soundEngine } from '../../shared/audio/soundEngine';
import {
  getTodayKey,
  getDailySeed,
  createPRNG,
  saveGameScore,
  getGameStats,
  canPlayInfiniteMode,
  incrementDailyInfinitePlays,
  grantRewardedInfinitePlay,
  saveArchiveScore,
} from '../../shared/storage/playerStorage';
import { useArcadePass } from '../../shared/context/ArcadePassContext';
import {
  isH5AdsEnabled,
  showRewardedAd,
  showInterstitialAd,
  evaluateWarpCheckpointEligibility,
} from '../../shared/ads/h5AdsService';
import {
  trackGameStart,
  trackShare,
  trackMonetizationEvent,
} from '../../shared/analytics/analyticsService';
import { shareResult, copyShareText } from '../../shared/share/shareService';
import { encodeChallenge, decodeChallenge } from '../../shared/challenge/challengeCodec';
import {
  Flame,
  RotateCcw,
  Calendar,
  Share2,
  Swords,
  Play,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Anchor,
  Compass,
  Check,
  ShipWheel,
  Infinity as InfinityIcon,
  BookOpen,
  Eye,
  Grid2x2,
  Clock,
  Wrench,
  Sparkles,
  X,
} from 'lucide-react';

export function FlagshipGame({
  onHome,
  onSelectGame,
  challengeCode,
  isStandalone = false,
}) {
  const [mode, setMode] = useState('menu'); // 'menu' | 'daily' | 'infinite' | 'challenge'
  const { isPassHolder, openPassModal } = useArcadePass();
  const [showArchive, setShowArchive] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showInfiniteGateModal, setShowInfiniteGateModal] = useState(false);

  const todayKey = getTodayKey();
  const todayVoyageNumber = getVoyageNumber(todayKey);

  const [activeDateKey, setActiveDateKey] = useState(null);
  const [isPracticeReplay, setIsPracticeReplay] = useState(false);

  // Load stats with one-time legacy flaghex migration (without double-writing on completion)
  const [stats, setStats] = useState(() => {
    const s = getGameStats('flagship');
    if (!s || s.gamesPlayed === 0) {
      const legacy = getGameStats('flaghex');
      if (legacy && legacy.gamesPlayed > 0) return legacy;
    }
    return s;
  });

  const [savedDailyDispatch, setSavedDailyDispatch] = useState(() =>
    getSavedDailyDispatch(todayKey)
  );
  const [discoveredFlagIds, setDiscoveredFlagIds] = useState(() => getDiscoveredFlagIds());
  const [newlyDiscoveredCount, setNewlyDiscoveredCount] = useState(0);
  const [showColorLabels, setShowColorLabels] = useState(() => getColorLabelsPref());
  const [countdown, setCountdown] = useState(() => getUtcCountdownParts());
  const [challengeData, setChallengeData] = useState(null);

  // Active game state
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxRoundStreak, setMaxRoundStreak] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [hullRepairedThisRun, setHullRepairedThisRun] = useState(false);
  const [history, setHistory] = useState([]);

  // Optional tactical clues for current round
  const [usedRegionClue, setUsedRegionClue] = useState(false);
  const [usedLayoutClue, setUsedLayoutClue] = useState(false);

  // Current round timer & reveal state
  const [timeLeft, setTimeLeft] = useState(ROUND_TIME_SECONDS);
  const [isRevealed, setIsRevealed] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [roundDeltaScore, setRoundDeltaScore] = useState(0);
  const [roundDeltaTime, setRoundDeltaTime] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copyToast, setCopyToast] = useState(null);

  const roundStartTimeRef = useRef(0);
  const timerIntervalRef = useRef(null);
  const lastTickSecondRef = useRef(null);
  const totalGameTimeRef = useRef(0);
  const infinitePoolRef = useRef([]);
  const activeSeedRef = useRef(getDailySeed(todayKey));
  const isFirstSessionRef = useRef(bumpAndCheckFirstSession());
  const infiniteRunsCompletedRef = useRef(0);
  const interstitialSchedulerRef = useRef({
    runStartAt: Date.now(),
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });

  const h5Active = isH5AdsEnabled({ isPassHolder, isStandalone });
  const infiniteCheck = canPlayInfiniteMode('flagship', isPassHolder);

  const showToast = useCallback((message) => {
    setCopyToast(message);
    setTimeout(() => setCopyToast(null), 2600);
  }, []);

  // Tick UTC midnight countdown on menu & game over screens
  useEffect(() => {
    if (mode !== 'menu' && !gameOver) return;
    setCountdown(getUtcCountdownParts());
    const id = setInterval(() => setCountdown(getUtcCountdownParts()), 1000);
    return () => clearInterval(id);
  }, [mode, gameOver]);

  // Decode incoming 1v1 challenge code (shows briefing card first instead of ambush-starting clock)
  useEffect(() => {
    if (challengeCode) {
      const decoded = decodeChallenge(challengeCode);
      if (decoded && (decoded.gameSlug === 'flagship' || decoded.gameSlug === 'flaghex')) {
        setChallengeData(decoded);
        setMode('menu');
        setGameOver(false);
      }
    }
  }, [challengeCode]);

  // Preload today's 5 daily flags on mount for instant reveals
  useEffect(() => {
    try {
      const seed = getDailySeed(todayKey);
      const prng = createPRNG(seed);
      const dailyQuestions = generateGameRound(DAILY_ROUNDS, FLAGS_DATASET, prng);
      dailyQuestions.forEach((q) => {
        if (q?.target) preloadFlag(q.target);
      });
    } catch {
      // ignore
    }
  }, [todayKey]);

  // Preload active questions & lookahead
  useEffect(() => {
    if (!questions || questions.length === 0) return;
    if (questions[currentIndex]?.target) preloadFlag(questions[currentIndex].target);
    if (questions[currentIndex + 1]?.target) preloadFlag(questions[currentIndex + 1].target);
    if (questions[currentIndex + 2]?.target) preloadFlag(questions[currentIndex + 2].target);
  }, [currentIndex, questions]);

  const handleToggleColorLabels = useCallback(() => {
    soundEngine.playTap();
    setShowColorLabels((prev) => {
      const next = !prev;
      setColorLabelsPref(next);
      return next;
    });
  }, []);

  const handleUseRegionClue = useCallback(() => {
    if (isRevealed || gameOver || usedRegionClue) return;
    soundEngine.playTap();
    setUsedRegionClue(true);
  }, [isRevealed, gameOver, usedRegionClue]);

  const handleUseLayoutClue = useCallback(() => {
    if (isRevealed || gameOver || usedLayoutClue) return;
    soundEngine.playTap();
    setUsedLayoutClue(true);
  }, [isRevealed, gameOver, usedLayoutClue]);

  const handleTimeout = useCallback(() => {
    soundEngine.playWrong();
    const elapsed = ROUND_TIME_SECONDS;
    totalGameTimeRef.current += elapsed;

    const currentQ = questions[currentIndex];
    if (!currentQ) return;

    setSelectedAnswer(null);
    setRoundDeltaScore(0);
    setRoundDeltaTime(elapsed);
    setStreak(0);
    if (mode === 'infinite') {
      setStrikes((prev) => prev + 1);
    }
    setIsRevealed(true);

    setHistory((prev) => [
      ...prev,
      {
        correct: false,
        target: currentQ.target,
        picked: null,
        timeSpent: elapsed,
        points: 0,
        timeout: true,
        usedClue: usedRegionClue || usedLayoutClue,
      },
    ]);
  }, [questions, currentIndex, mode, usedRegionClue, usedLayoutClue]);

  const handleTimeoutRef = useRef(handleTimeout);
  handleTimeoutRef.current = handleTimeout;

  // Round Timer Loop
  useEffect(() => {
    if (mode === 'menu' || gameOver || isRevealed) {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      return;
    }

    roundStartTimeRef.current = Date.now();
    lastTickSecondRef.current = null;
    setTimeLeft(ROUND_TIME_SECONDS);

    timerIntervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - roundStartTimeRef.current) / 1000;
      const remaining = Math.max(0, ROUND_TIME_SECONDS - elapsed);
      setTimeLeft(remaining);

      if (remaining <= 5 && remaining > 0) {
        const tickSlot = Math.ceil(remaining);
        if (lastTickSecondRef.current !== tickSlot) {
          lastTickSecondRef.current = tickSlot;
          soundEngine.playTick();
        }
      }

      if (remaining <= 0) {
        clearInterval(timerIntervalRef.current);
        handleTimeoutRef.current();
      }
    }, 50);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [currentIndex, isRevealed, mode, gameOver]);

  const handleChoice = useCallback(
    (option) => {
      if (isRevealed || gameOver) return;
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

      const elapsed = Math.min(
        ROUND_TIME_SECONDS,
        (Date.now() - roundStartTimeRef.current) / 1000
      );
      totalGameTimeRef.current += elapsed;

      const currentQ = questions[currentIndex];
      if (!currentQ) return;

      const isCorrect = option.id === currentQ.target.id;
      const usedAnyClue = usedRegionClue || usedLayoutClue;
      setSelectedAnswer(option);

      const roundPoints = calculateRoundPoints({
        isCorrect,
        elapsed,
        maxTime: ROUND_TIME_SECONDS,
        usedRegionClue,
        usedLayoutClue,
      });

      if (isCorrect) {
        soundEngine.playCorrect();
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (nextStreak > maxRoundStreak) setMaxRoundStreak(nextStreak);
        if (nextStreak >= 3) soundEngine.playStreak();
      } else {
        soundEngine.playWrong();
        setStreak(0);
        if (mode === 'infinite') {
          setStrikes((prev) => prev + 1);
        }
      }

      setRoundDeltaScore(roundPoints);
      setRoundDeltaTime(elapsed);
      setTotalScore((prev) => prev + roundPoints);
      setIsRevealed(true);

      setHistory((prev) => [
        ...prev,
        {
          correct: isCorrect,
          target: currentQ.target,
          picked: option,
          timeSpent: elapsed,
          points: roundPoints,
          timeout: false,
          usedClue: usedAnyClue,
        },
      ]);
    },
    [
      isRevealed,
      gameOver,
      questions,
      currentIndex,
      usedRegionClue,
      usedLayoutClue,
      streak,
      maxRoundStreak,
      mode,
    ]
  );

  const finishGame = useCallback(() => {
    setGameOver(true);
    const correctEntries = history.filter((h) => h.correct);
    const correctCount = correctEntries.length;
    const finalScore = totalScore;
    const isOfficialDaily = mode === 'daily' && !activeDateKey && !isPracticeReplay;
    const totalCount =
      mode === 'infinite' ? Math.max(1, history.length) : questions.length || DAILY_ROUNDS;

    // Log correctly identified flags into persistent Admiralty Codex
    const beforeSet = new Set(getDiscoveredFlagIds());
    const correctIds = correctEntries.map((h) => h.target?.id).filter(Boolean);
    const newlyFound = correctIds.filter((id) => !beforeSet.has(id)).length;
    const updatedCodex = recordDiscoveredFlags(correctIds);
    setDiscoveredFlagIds(updatedCodex);
    setNewlyDiscoveredCount(newlyFound);

    if (mode === 'infinite') {
      infiniteRunsCompletedRef.current += 1;
    }

    if (activeDateKey) {
      saveArchiveScore('flagship', activeDateKey, finalScore);
    } else if (!isPracticeReplay) {
      // Single canonical write to 'flagship' (fixes legacy double-analytics bug)
      saveGameScore('flagship', finalScore, isOfficialDaily, correctCount);
      setStats(getGameStats('flagship'));

      if (isOfficialDaily) {
        const dispatchPayload = {
          voyageNumber: todayVoyageNumber,
          totalScore: finalScore,
          correctCount,
          totalCount,
          totalTime: totalGameTimeRef.current,
          maxRoundStreak,
          seed: activeSeedRef.current,
          history: history.map((h) => ({
            correct: h.correct,
            usedClue: Boolean(h.usedClue),
            timeSpent: h.timeSpent,
            points: h.points,
            target: {
              id: h.target.id,
              country: h.target.country,
              colors: h.target.colors,
              proportions: h.target.proportions,
            },
          })),
        };
        saveDailyDispatch(todayKey, dispatchPayload);
        setSavedDailyDispatch({ ...dispatchPayload, dateKey: todayKey });
      }
    }

    const won =
      mode === 'infinite'
        ? correctCount >= 10 || finalScore >= 8000
        : finalScore >= totalCount * 700 || correctCount >= Math.ceil(totalCount * 0.8);

    if (won) {
      setShowConfetti(true);
      soundEngine.playBullseye();
    }
  }, [
    history,
    totalScore,
    mode,
    activeDateKey,
    isPracticeReplay,
    questions.length,
    todayVoyageNumber,
    maxRoundStreak,
    todayKey,
  ]);

  const handleNextRound = useCallback(() => {
    soundEngine.playTap();

    if (mode === 'infinite') {
      if (strikes >= INFINITE_MAX_STRIKES) {
        finishGame();
        return;
      }

      const nextIdx = currentIndex + 1;
      if (nextIdx + 2 >= questions.length) {
        if (!infinitePoolRef.current || infinitePoolRef.current.length === 0) {
          infinitePoolRef.current = generateInfiniteFlagPool(FLAGS_DATASET, Math.random);
        }
        const nextFlag = infinitePoolRef.current.shift();
        const nextQ = generateQuestion(nextFlag, FLAGS_DATASET, Math.random);
        setQuestions((prev) => [...prev, nextQ]);
      }

      setUsedRegionClue(false);
      setUsedLayoutClue(false);
      setIsRevealed(false);
      setSelectedAnswer(null);
      setCurrentIndex(nextIdx);
      return;
    }

    if (currentIndex + 1 >= questions.length) {
      finishGame();
    } else {
      setUsedRegionClue(false);
      setUsedLayoutClue(false);
      setIsRevealed(false);
      setSelectedAnswer(null);
      setCurrentIndex((prev) => prev + 1);
    }
  }, [mode, strikes, currentIndex, questions.length, finishGame]);

  // Rewarded Video: Repair Hull (-1 Foul) once per Infinite run
  const handleRepairHull = useCallback(() => {
    showRewardedAd({
      name: 'flagship_repair_hull',
      isPassHolder,
      isStandalone,
      onReward: () => {
        setHullRepairedThisRun(true);
        setStrikes((prev) => Math.max(0, prev - 1));
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        trackMonetizationEvent('flagship_hull_repaired', { source: 'rewarded_ad', score: totalScore });
        showToast('Hull repaired! 1 foul cleared. Patrol continues.');

        // Immediately advance to next vessel
        const nextIdx = currentIndex + 1;
        if (nextIdx + 2 >= questions.length) {
          if (!infinitePoolRef.current || infinitePoolRef.current.length === 0) {
            infinitePoolRef.current = generateInfiniteFlagPool(FLAGS_DATASET, Math.random);
          }
          const nextFlag = infinitePoolRef.current.shift();
          const nextQ = generateQuestion(nextFlag, FLAGS_DATASET, Math.random);
          setQuestions((prev) => [...prev, nextQ]);
        }
        setUsedRegionClue(false);
        setUsedLayoutClue(false);
        setIsRevealed(false);
        setSelectedAnswer(null);
        setCurrentIndex(nextIdx);
      },
      onUnavailable: () => {
        showToast('Ad unavailable right now. Sealing dispatch.');
      },
    });
  }, [isPassHolder, isStandalone, totalScore, currentIndex, questions.length, showToast]);

  // Start Daily or Archive Voyage (strict string guard fixes P0 SyntheticEvent bug)
  const startDailyGame = useCallback(
    (customDateKey = null, { practice = false } = {}) => {
      soundEngine.playTap();
      const validArchiveDate =
        typeof customDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(customDateKey.trim())
          ? customDateKey.trim()
          : null;

      const seedDate = validArchiveDate || todayKey;
      const seed = getDailySeed(seedDate);
      activeSeedRef.current = seed;
      setActiveDateKey(validArchiveDate);
      setIsPracticeReplay(Boolean(practice && !validArchiveDate));

      const prng = createPRNG(seed);
      const roundQuestions = generateGameRound(DAILY_ROUNDS, FLAGS_DATASET, prng);

      setQuestions(roundQuestions);
      setCurrentIndex(0);
      setTotalScore(0);
      setStreak(0);
      setMaxRoundStreak(0);
      setStrikes(0);
      setHullRepairedThisRun(false);
      setUsedRegionClue(false);
      setUsedLayoutClue(false);
      setHistory([]);
      setIsRevealed(false);
      setSelectedAnswer(null);
      setGameOver(false);
      setShowConfetti(false);
      setNewlyDiscoveredCount(0);
      totalGameTimeRef.current = 0;
      setMode('daily');

      trackGameStart(
        'flagship',
        validArchiveDate ? 'archive' : practice ? 'daily_practice' : 'daily'
      );
    },
    [todayKey]
  );

  // Actual Infinite session launch (called after gate / optional interstitial)
  const beginInfiniteSession = useCallback(() => {
    setActiveDateKey(null);
    setIsPracticeReplay(false);

    const sessionSeed = Math.floor(Math.random() * 999999) + 1;
    activeSeedRef.current = sessionSeed;

    const orderedFlags = generateInfiniteFlagPool(FLAGS_DATASET, Math.random);
    const initialFlags = orderedFlags.slice(0, 5);
    // Store remaining pool without duplicating the initial 5 flags
    infinitePoolRef.current = orderedFlags.slice(5);

    const initialBatch = initialFlags.map((flag) =>
      generateQuestion(flag, FLAGS_DATASET, Math.random)
    );

    setQuestions(initialBatch);
    setCurrentIndex(0);
    setTotalScore(0);
    setStreak(0);
    setMaxRoundStreak(0);
    setStrikes(0);
    setHullRepairedThisRun(false);
    setUsedRegionClue(false);
    setUsedLayoutClue(false);
    setHistory([]);
    setIsRevealed(false);
    setSelectedAnswer(null);
    setGameOver(false);
    setShowConfetti(false);
    setNewlyDiscoveredCount(0);
    totalGameTimeRef.current = 0;
    setMode('infinite');

    trackGameStart('flagship', 'infinite');
  }, []);

  // Start Infinite Sea Patrol (with Rewarded Ad option + Hook-Then-Cadence Interstitial)
  const startInfiniteGame = useCallback(() => {
    soundEngine.playTap();

    const startWithOptionalInterstitial = () => {
      if (infiniteRunsCompletedRef.current > 0) {
        const evaluation = evaluateWarpCheckpointEligibility(
          interstitialSchedulerRef.current,
          {
            now: Date.now(),
            mode: 'infinite',
            isFirstSession: isFirstSessionRef.current,
            isPassHolder,
            isStandalone,
            h5Enabled: h5Active,
            sectorsCleared: infiniteRunsCompletedRef.current * 4,
            attemptsOnClearedSector: 1,
          }
        );
        interstitialSchedulerRef.current = evaluation.nextState;
        if (evaluation.eligible) {
          showInterstitialAd({
            name: 'flagship_patrol_break',
            type: 'next',
            isPassHolder,
            isStandalone,
            onDone: () => {
              beginInfiniteSession();
            },
          });
          return;
        }
      }
      beginInfiniteSession();
    };

    const check = canPlayInfiniteMode('flagship', isPassHolder);
    if (!check.allowed) {
      if (h5Active) {
        setShowInfiniteGateModal(true);
        return;
      }
      openPassModal(
        'plans',
        "You've used today's free Infinite Sea Patrol. Unlock unlimited patrols, past archives & ad-free play with the Arcade Pass."
      );
      return;
    }

    incrementDailyInfinitePlays('flagship');
    startWithOptionalInterstitial();
  }, [isPassHolder, isStandalone, h5Active, openPassModal, beginInfiniteSession]);

  const handleWatchAdForInfinite = useCallback(() => {
    setShowInfiniteGateModal(false);
    showRewardedAd({
      name: 'flagship_extra_patrol',
      isPassHolder,
      isStandalone,
      onReward: () => {
        grantRewardedInfinitePlay('flagship');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('flagship');
        trackMonetizationEvent('flagship_infinite_rewarded', { source: 'rewarded_ad' });
        beginInfiniteSession();
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Infinite Sea Patrols & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  }, [isPassHolder, isStandalone, beginInfiniteSession, openPassModal]);

  // Start 1v1 Head-to-Head Challenge on exact challenger seed
  const startChallenge = useCallback((decoded) => {
    if (!decoded) return;
    soundEngine.playTap();
    activeSeedRef.current = decoded.seed;
    setActiveDateKey(null);
    setIsPracticeReplay(false);

    const prng = createPRNG(decoded.seed);
    const roundQuestions = generateGameRound(DAILY_ROUNDS, FLAGS_DATASET, prng);

    setQuestions(roundQuestions);
    setCurrentIndex(0);
    setTotalScore(0);
    setStreak(0);
    setMaxRoundStreak(0);
    setStrikes(0);
    setHullRepairedThisRun(false);
    setUsedRegionClue(false);
    setUsedLayoutClue(false);
    setHistory([]);
    setIsRevealed(false);
    setSelectedAnswer(null);
    setGameOver(false);
    setShowConfetti(false);
    setNewlyDiscoveredCount(0);
    totalGameTimeRef.current = 0;
    setMode('challenge');

    trackGameStart('flagship', 'challenge');
  }, []);

  // Keyboard shortcuts (1-4 pick, R region clue, L layout clue, A color labels, Enter/Space next)
  useEffect(() => {
    if (mode === 'menu' || gameOver || showArchive || showCodex || showInfiniteGateModal) {
      return;
    }
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (!isRevealed) {
        const q = questions[currentIndex];
        if (!q) return;
        if (e.key >= '1' && e.key <= '4') {
          const idx = Number(e.key) - 1;
          if (q.options[idx]) {
            e.preventDefault();
            soundEngine.playTap();
            handleChoice(q.options[idx]);
          }
        } else if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          handleUseRegionClue();
        } else if (e.key.toLowerCase() === 'l') {
          e.preventDefault();
          handleUseLayoutClue();
        } else if (e.key.toLowerCase() === 'a') {
          e.preventDefault();
          handleToggleColorLabels();
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNextRound();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    gameOver,
    showArchive,
    showCodex,
    showInfiniteGateModal,
    isRevealed,
    questions,
    currentIndex,
    handleChoice,
    handleUseRegionClue,
    handleUseLayoutClue,
    handleToggleColorLabels,
    handleNextRound,
  ]);

  // Share active run (or saved daily dispatch from menu) with exact seed
  const handleShare = async (dispatchOverride = null) => {
    soundEngine.playTap();
    const src = dispatchOverride || {
      mode,
      voyageNumber: getVoyageNumber(activeDateKey || todayKey),
      totalScore,
      totalTime: totalGameTimeRef.current,
      history,
      seed: activeSeedRef.current,
    };

    const shareMode = dispatchOverride ? 'daily' : src.mode;
    const correctCount = src.history.filter((h) => h.correct).length;
    const totalCount =
      shareMode === 'infinite' ? src.history.length : Math.max(DAILY_ROUNDS, src.history.length);
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://minty.red';
    const challenge = encodeChallenge('flagship', src.seed, src.totalScore, src.totalTime);
    const challengeUrl = `${origin}/flagship?c=${challenge}`;

    const text = formatFlagshipShareText({
      mode: shareMode,
      voyageNumber: src.voyageNumber,
      totalScore: src.totalScore,
      totalTime: src.totalTime,
      streak: stats.currentStreak,
      history: src.history,
      challengeUrl,
    });

    const res = await shareResult({
      gameTitle: 'Flagship',
      score: correctCount,
      total: totalCount,
      timeSeconds: src.totalTime,
      streak: stats.currentStreak,
      history: src.history,
      challengeCode: challenge,
      customText: text,
    });

    if (res.success || res.method === 'clipboard') {
      showToast('Admiralty dispatch copied to clipboard!');
    }
  };

  // Create exact-seed 1v1 Challenge link (friends play the exact same 5 flags)
  const handleCreateChallenge = async () => {
    soundEngine.playTap();
    const seed = activeSeedRef.current || getDailySeed(activeDateKey || todayKey);
    const code = encodeChallenge('flagship', seed, totalScore, totalGameTimeRef.current);
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://minty.red';
    const url = `${origin}/flagship?c=${code}`;

    trackShare('flagship', 'challenge_link', totalScore);
    const emojiBlocks = history
      .map((h) => {
        if (!h.correct) return '🟥';
        if (h.usedClue) return '🟨';
        return '🟩';
      })
      .join(' ');
    const challengeLines = [`⚓ FLAGSHIP: ${totalScore.toLocaleString()} pts`];
    if (emojiBlocks) challengeLines.push(emojiBlocks);
    challengeLines.push(`Can you identify more flags? 👉 ${url}`);
    const copied = await copyShareText(challengeLines.join('\n'));
    if (copied) {
      showToast('1v1 challenge link copied (same 5 flags)!');
    }
  };

  const currentQ = questions[currentIndex];
  const currentVoyageNum = getVoyageNumber(activeDateKey || todayKey);
  const currentCluePenalty =
    (usedRegionClue ? CLUE_COSTS.region : 0) + (usedLayoutClue ? CLUE_COSTS.layout : 0);

  const rating = getFlagshipRating({
    mode,
    correctCount: history.filter((h) => h.correct).length,
    totalCount: mode === 'infinite' ? history.length : questions.length || DAILY_ROUNDS,
  });

  const canOfferRepairHull =
    mode === 'infinite' &&
    isRevealed &&
    strikes >= INFINITE_MAX_STRIKES &&
    !hullRepairedThisRun &&
    h5Active &&
    history.filter((h) => h.correct).length >= 3;

  return (
    <GameContainer
      title="FLAGSHIP"
      subtitle="Flag Identification"
      streak={stats.currentStreak}
      onHome={onHome}
      showConfetti={showConfetti}
      desktopRailGame={isStandalone ? null : 'flagship'}
      className="bg-[#040810] selection:bg-amber-500 selection:text-black"
      viewboxClassName="font-naval"
    >
      {/* ============================================================ */}
      {/* --- MENU SCREEN: COMMANDER'S BRIDGE TERMINAL --- */}
      {/* ============================================================ */}
      {mode === 'menu' && (
        <div className="w-full space-y-3.5 sm:space-y-4 text-center animate-in fade-in duration-300 my-auto py-1">
          {/* Compact Hero Emblem & Pitch */}
          <div className="flex flex-col items-center">
            <div
              className="relative mx-auto w-20 h-20 rounded-3xl p-1 shadow-2xl shadow-amber-600/20"
              style={{
                background:
                  'linear-gradient(135deg, #78350f 0%, #d97706 40%, #92400e 70%, #451a03 100%)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.8), inset 0 1px 2px rgba(255,255,255,0.4)',
              }}
            >
              <div className="w-full h-full bg-[#060c16] rounded-2xl flex items-center justify-center border border-amber-400/40">
                <ShipWheel
                  className="w-9 h-9 text-amber-400 animate-spin"
                  style={{ animationDuration: '24s' }}
                />
              </div>
            </div>

            <div className="mt-2.5">
              <div className="text-[10px] font-mono-code text-amber-400 uppercase tracking-widest font-bold">
                Voyage #{todayVoyageNumber} • {FLAGS_DATASET.length} Nations
              </div>
              <h1 className="text-2xl font-black text-white uppercase tracking-wider mt-0.5">
                Flagship
              </h1>
              <p className="text-xs text-slate-300 max-w-xs mx-auto mt-1 font-sans leading-snug">
                Identify national flags from their{' '}
                <span className="text-amber-400 font-semibold">color-proportion pie chart</span>{' '}
                before time runs out.
              </p>
            </div>
          </div>

          {/* 1v1 Head-to-Head Challenge Briefing Card */}
          {challengeData && (
            <div className="p-3.5 rounded-2xl bg-indigo-500/15 border border-indigo-400/50 text-left font-sans space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs uppercase font-naval">
                  <Swords className="w-4 h-4 text-amber-400" />
                  1v1 Admiralty Challenge
                </div>
                <button
                  type="button"
                  onClick={() => setChallengeData(null)}
                  className="text-slate-400 hover:text-white p-0.5"
                  aria-label="Dismiss challenge"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-200 leading-snug">
                Challenger scored{' '}
                <span className="font-bold text-white">
                  {Number(challengeData.challengerScore || 0).toLocaleString()} pts
                </span>{' '}
                in <span className="font-bold text-amber-300">{challengeData.challengerTime}s</span>.
                Same 5 flags. Ready to beat them?
              </p>
              <button
                type="button"
                onClick={() => startChallenge(challengeData)}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Swords className="w-4 h-4" />
                Accept 1v1 Challenge
              </button>
            </div>
          )}

          {/* Primary Launch Area */}
          <div className="space-y-2.5">
            {savedDailyDispatch ? (
              /* Sealed Official Daily Dispatch Card */
              <div className="p-3.5 rounded-2xl bg-[#08121f] border-2 border-amber-500/50 text-left space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs font-black text-white uppercase tracking-wider">
                      Voyage #{savedDailyDispatch.voyageNumber} Sealed
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-code text-amber-300 font-bold">
                    {savedDailyDispatch.correctCount}/{savedDailyDispatch.totalCount || DAILY_ROUNDS} •{' '}
                    {savedDailyDispatch.totalScore.toLocaleString()} PTS
                  </span>
                </div>

                <YardarmRigging
                  totalRounds={DAILY_ROUNDS}
                  currentIndex={DAILY_ROUNDS}
                  history={savedDailyDispatch.history || []}
                  compact
                />

                <DailyPercentileChart
                  game="flagship"
                  score={savedDailyDispatch.totalScore}
                  maxScore={5000}
                  dateKey={savedDailyDispatch.dateKey}
                  isDaily={true}
                  accentColor="#fbbf24"
                />

                <div className="flex items-center justify-between text-[10px] font-mono-code text-slate-400 pt-0.5">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-sky-400" />
                    Next Voyage #{todayVoyageNumber + 1} in{' '}
                    <strong className="text-sky-300">{countdown.formatted}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleShare(savedDailyDispatch)}
                    className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share Result
                  </button>
                  <button
                    type="button"
                    onClick={() => startDailyGame(null, { practice: true })}
                    className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all font-sans"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                    Practice Replay
                  </button>
                </div>
              </div>
            ) : (
              /* Fresh Daily Voyage Launch CTA */
              <button
                type="button"
                onClick={() => startDailyGame(null)}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs tracking-wider shadow-lg shadow-amber-500/30 active:scale-[0.98] transition-all flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5 text-left">
                  <div className="w-9 h-9 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                    <Play className="w-5 h-5 fill-slate-950 text-slate-950" />
                  </div>
                  <div>
                    <div className="text-sm font-black leading-none flex items-center gap-1.5">
                      <span>PLAY DAILY</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-950/15 font-mono-code font-bold">
                        #{todayVoyageNumber}
                      </span>
                    </div>
                    <div className="text-[10px] text-amber-950/90 font-mono-code font-bold mt-1">
                      5 Flags • Easy → Hard
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-slate-950 text-amber-400 shrink-0">
                  Start
                </span>
              </button>
            )}

            {/* Infinite Sea Patrol CTA */}
            <button
              type="button"
              onClick={startInfiniteGame}
              className="w-full py-3 px-4 rounded-2xl bg-[#08121f] hover:bg-[#0c1a2d] border-2 border-amber-500/40 hover:border-amber-400 text-white font-bold text-xs tracking-wider active:scale-[0.98] transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-2.5 text-left">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                  <InfinityIcon className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <div className="text-sm font-black text-amber-200 leading-none">
                    PLAY INFINITE
                  </div>
                  <div className="text-[10px] text-slate-300 font-mono-code mt-1">
                    {isPassHolder
                      ? 'Endless Flags • Unlimited Pass'
                      : infiniteCheck.allowed
                      ? 'Endless Flags • 1 Free Daily Run'
                      : h5Active
                      ? 'Watch Short Ad for +1 Run'
                      : '3 Strikes • Pass Unlocks Unlimited'}
                  </div>
                </div>
              </div>
              <Play className="w-4 h-4 fill-amber-400 text-amber-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>

            {/* Utility Row: Past Voyages Archive + Flag Codex */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setShowArchive(true);
                }}
                className="py-2.5 px-3 rounded-xl bg-[#07111e] border border-amber-900/50 hover:border-amber-500/50 text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] font-sans"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                <span>Voyage Archive</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setShowCodex(true);
                }}
                className="py-2.5 px-3 rounded-xl bg-[#07111e] border border-amber-900/50 hover:border-amber-500/50 text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] font-sans"
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  Codex {discoveredFlagIds.length}/{FLAGS_DATASET.length}
                </span>
              </button>
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-3 gap-2 font-mono-code">
            <div className="p-2 rounded-xl bg-[#07111e] border border-amber-900/40 text-center">
              <div className="text-[9px] text-slate-400 uppercase font-semibold">HIGH SCORE</div>
              <div className="text-base font-black text-white">
                {(stats.highScore || 0).toLocaleString()}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-[#07111e] border border-amber-900/40 text-center">
              <div className="text-[9px] text-slate-400 uppercase font-semibold">STREAK</div>
              <div className="text-base font-black text-amber-400 flex items-center justify-center gap-1">
                <Flame className="w-3.5 h-3.5 fill-amber-400" />
                {stats.currentStreak || 0}
              </div>
            </div>
            <div className="p-2 rounded-xl bg-[#07111e] border border-amber-900/40 text-center">
              <div className="text-[9px] text-slate-400 uppercase font-semibold">PATROLS</div>
              <div className="text-base font-black text-sky-400">{stats.gamesPlayed || 0}</div>
            </div>
          </div>

          {/* Menu Ad Banner */}
          <div className="pt-0.5">
            <AdBanner game="flagship" onSelectGame={onSelectGame} />
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* --- ACTIVE GAMEPLAY SCREEN (HERO-FIRST MOBILE LAYOUT) --- */}
      {/* ============================================================ */}
      {mode !== 'menu' && !gameOver && currentQ && (
        <div className="w-full space-y-2.5 animate-in fade-in duration-200">
          {/* 1. Compact Combined Masthead Bridge Telemetry (~72px) */}
          <div className="w-full bg-[#08121f] border border-amber-900/60 rounded-2xl p-2.5 shadow-xl space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-code">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-amber-300 uppercase whitespace-nowrap">
                  {mode === 'infinite'
                    ? `PATROL #${currentIndex + 1}`
                    : mode === 'challenge'
                    ? `1v1 • ${currentIndex + 1}/${questions.length}`
                    : `VOYAGE #${currentVoyageNum} • ${currentIndex + 1}/${questions.length}`}
                </span>

                {/* Difficulty Tier Pill */}
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold shrink-0 ${
                    getDifficultyTierMeta(currentQ.target.tier).badgeClass
                  }`}
                >
                  {getDifficultyTierMeta(currentQ.target.tier).short}
                </span>

                {mode === 'infinite' && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[9px] flex items-center gap-0.5 shrink-0">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`font-bold ${i < strikes ? 'text-rose-400' : 'text-slate-600'}`}
                      >
                        ✕
                      </span>
                    ))}
                  </span>
                )}

                {streak >= 2 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-bold flex items-center gap-0.5 shrink-0">
                    <Flame className="w-2.5 h-2.5 fill-amber-400" />
                    {streak}x
                  </span>
                )}
              </div>

              <div className="text-right shrink-0">
                <span className="text-xs font-black text-amber-400">
                  {totalScore.toLocaleString()}
                </span>
                <span className="text-[9px] text-slate-400 ml-1">PTS</span>
              </div>
            </div>

            <YardarmRigging
              totalRounds={questions.length}
              currentIndex={currentIndex}
              history={history}
              isInfinite={mode === 'infinite'}
              strikes={strikes}
              compact
            />

            <BourdonSteamStrip
              timeLeft={timeLeft}
              maxTime={ROUND_TIME_SECONDS}
              cluePenalty={currentCluePenalty}
            />
          </div>

          {/* Hidden eager preload for current flag */}
          <div className="hidden" aria-hidden="true">
            <img
              src={currentQ.target.image || `/images/flags/${currentQ.target.id}.svg`}
              alt=""
              loading="eager"
              decoding="sync"
            />
          </div>

          {/* 2. Centered Hero Stage: Spyglass Optical Signal OR Non-Clipping Vessel Reveal */}
          {!isRevealed ? (
            <div className="w-full rounded-2xl bg-[#07111e] border-2 border-amber-900/60 p-3 shadow-2xl space-y-2.5 relative">
              {/* Top Utility Bar: Status + Zero-Penalty Color Labels Accessibility Toggle */}
              <div className="flex items-center justify-between text-[10px] font-mono-code">
                <span className="text-amber-300/90 font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <Anchor className="w-3 h-3 text-amber-400" />
                  <span>Spyglass Signal</span>
                  {isPracticeReplay && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[8px]">
                      PRACTICE
                    </span>
                  )}
                </span>

                <button
                  type="button"
                  onClick={handleToggleColorLabels}
                  title="Toggle colorblind-friendly color names & percentages (no point penalty)"
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-sans font-semibold flex items-center gap-1 transition-colors ${
                    showColorLabels
                      ? 'bg-sky-500/20 border-sky-400/70 text-sky-200'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-amber-500/50'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>{showColorLabels ? 'Labels On' : 'Color Labels'}</span>
                </button>
              </div>

              {/* Hero Enlarged Concentric Spyglass Lens */}
              <div className="flex flex-col items-center justify-center py-0.5">
                <SpyglassLensDisplay
                  target={currentQ.target}
                  sizeClass="w-36 h-36 sm:w-44 sm:h-44"
                />
              </div>

              {/* Optional Colorblind-Friendly Color Labels Legend (0 penalty) */}
              {showColorLabels && (
                <div className="animate-in fade-in duration-150">
                  <ColorBreakdownBar target={currentQ.target} showChips compact />
                </div>
              )}

              {/* Tactical Instruments Row: Region Bearing (-200) & Layout Scan (-350) */}
              <div className="grid grid-cols-2 gap-2 pt-0.5 font-sans">
                {usedRegionClue ? (
                  <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/50 flex items-center justify-center gap-1.5 text-[11px] text-amber-200 font-semibold">
                    <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">{currentQ.target.continent}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleUseRegionClue}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 hover:border-amber-500/60 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Region</span>
                    <span className="text-[9px] font-mono-code text-amber-400/90">
                      -{CLUE_COSTS.region}
                    </span>
                  </button>
                )}

                {usedLayoutClue ? (
                  <div className="px-2 py-1 rounded-xl bg-amber-500/10 border border-amber-400/50 flex items-center justify-center gap-1.5 text-[10px] text-amber-200 font-semibold">
                    <LayoutSilhouetteIcon layout={currentQ.target.layout} className="w-7 h-4.5" />
                    <span className="truncate">
                      {LAYOUT_METADATA[currentQ.target.layout]?.label || 'Ensign'}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleUseLayoutClue}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 hover:border-amber-500/60 text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Grid2x2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Layout</span>
                    <span className="text-[9px] font-mono-code text-amber-400/90">
                      -{CLUE_COSTS.layout}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Non-Clipping Inline Vessel Reveal Card */
            <div className="w-full rounded-2xl bg-[#07111e] border-2 border-amber-400/80 p-3.5 shadow-2xl space-y-3 animate-in fade-in zoom-in-95 duration-200">
              {/* Verification Header */}
              <div className="flex items-center justify-between gap-2">
                {selectedAnswer && selectedAnswer.id === currentQ.target.id ? (
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 font-sans">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {roundDeltaTime <= FAST_SOLVE_THRESHOLD_SECONDS &&
                      !usedRegionClue &&
                      !usedLayoutClue
                        ? 'Lightning Sighting!'
                        : 'Vessel Identified!'}
                    </span>
                  </span>
                ) : (
                  <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5 font-sans">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{selectedAnswer ? 'Incorrect Signal' : 'Steam Pressure Vented'}</span>
                  </span>
                )}

                <span className="text-[11px] font-mono-code font-bold">
                  {roundDeltaScore > 0 ? (
                    <span className="text-amber-300">
                      +{roundDeltaScore} PTS • {roundDeltaTime.toFixed(1)}s
                    </span>
                  ) : mode === 'infinite' ? (
                    <span className="text-rose-300">
                      Foul {strikes}/{INFINITE_MAX_STRIKES}
                    </span>
                  ) : (
                    <span className="text-slate-400">0 PTS</span>
                  )}
                </span>
              </div>

              {/* Flag Graphic + Country Intelligence */}
              <div className="flex items-start gap-3">
                <FlagGraphic flag={currentQ.target} size="md" />
                <div className="flex-1 min-w-0 font-sans">
                  <div className="text-base sm:text-lg font-black text-white leading-tight">
                    {currentQ.target.country}
                  </div>
                  <div className="text-[10px] font-mono-code text-amber-300/90 mt-0.5">
                    {currentQ.target.continent} •{' '}
                    {LAYOUT_METADATA[currentQ.target.layout]?.label || 'Sovereign Ensign'}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug mt-1">
                    {currentQ.target.trivia}
                  </p>
                </div>
              </div>

              {/* Proportional Color Breakdown Bridge */}
              <ColorBreakdownBar target={currentQ.target} showChips compact />

              {/* Action Buttons (including Rewarded "Repair Hull" second chance in Infinite) */}
              <div className="space-y-2 pt-0.5">
                {canOfferRepairHull && (
                  <button
                    type="button"
                    onClick={handleRepairHull}
                    className="w-full py-2.5 px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-lg shadow-sky-500/20 font-sans"
                  >
                    <Wrench className="w-4 h-4" />
                    <span>Repair Hull (-1 Foul) • Watch Short Ad</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNextRound}
                  className="w-full py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.99] shadow-lg shadow-amber-500/25 font-mono-code"
                >
                  <span>
                    {mode === 'infinite' && strikes >= INFINITE_MAX_STRIKES
                      ? 'SEAL DISPATCH & VIEW LOGBOOK'
                      : mode !== 'infinite' && currentIndex + 1 >= questions.length
                      ? 'CONCLUDE VOYAGE & VIEW LOGBOOK'
                      : 'NEXT VESSEL'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                </button>

                {mode === 'infinite' && strikes < INFINITE_MAX_STRIKES && currentIndex > 0 && (
                  <button
                    type="button"
                    onClick={finishGame}
                    className="w-full py-0.5 text-center text-[10px] text-slate-400 hover:text-amber-300 font-mono-code transition-colors"
                  >
                    Conclude Patrol Early & Bank Honors ({totalScore.toLocaleString()} pts)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 3. Full-Width 2x2 Spacious Telegraph Answer Keys */}
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 w-full">
            {currentQ.options.map((option, idx) => {
              let btnStyle =
                'bg-gradient-to-b from-[#14263e] to-[#0a1626] border-2 border-amber-500/75 hover:border-amber-400 text-white';

              if (isRevealed) {
                if (option.id === currentQ.target.id) {
                  btnStyle =
                    'bg-gradient-to-b from-emerald-800 to-emerald-950 border-2 border-emerald-400 text-emerald-100 telegraph-btn-correct';
                } else if (selectedAnswer && selectedAnswer.id === option.id) {
                  btnStyle =
                    'bg-rose-950/85 border-2 border-rose-500 text-rose-200 telegraph-btn-wrong opacity-85';
                } else {
                  btnStyle = 'bg-[#060c16]/50 border-slate-800/50 text-slate-500 opacity-35';
                }
              }

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={isRevealed}
                  onClick={() => {
                    soundEngine.playTap();
                    handleChoice(option);
                  }}
                  className={`telegraph-btn min-h-[64px] sm:min-h-[70px] px-3 py-2.5 rounded-xl text-left transition-all active:scale-[0.98] flex flex-col justify-between relative ${btnStyle}`}
                >
                  <div className="flex items-center justify-between w-full text-[9px] font-mono-code text-amber-400/80">
                    <span className="font-bold">0{idx + 1}</span>
                    {isRevealed && option.id === currentQ.target.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                    ) : (
                      <span className="hidden sm:inline px-1 rounded bg-black/30 border border-amber-500/25 text-[8px] text-amber-300/75">
                        KEY {idx + 1}
                      </span>
                    )}
                  </div>

                  <div className="font-sans font-bold text-xs sm:text-sm leading-tight line-clamp-2 text-slate-100 pt-1">
                    {option.country}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Gameplay Bottom Ad Banner */}
          <div className="pt-0.5">
            <AdBanner game="flagship" onSelectGame={onSelectGame} />
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* --- GAME OVER SUMMARY SCREEN: ADMIRALTY VOYAGE LOGBOOK --- */}
      {/* ============================================================ */}
      {gameOver && (
        <div className="w-full space-y-3.5 text-center animate-in zoom-in-95 duration-300 py-1">
          {/* Header Title */}
          <div className="space-y-0.5">
            <span className="text-[10px] uppercase font-mono-code font-bold tracking-widest text-amber-400">
              {mode === 'daily'
                ? isPracticeReplay
                  ? `Voyage #${currentVoyageNum} • Practice Replay`
                  : `Daily Voyage #${currentVoyageNum} • Sealed`
                : mode === 'challenge'
                ? '1v1 Admiralty Dispatch • Sealed'
                : 'Infinite Patrol • Dispatch Sealed'}
            </span>
            <h2 className={`text-3xl font-black ${rating.color} uppercase tracking-wider`}>
              {rating.title}
            </h2>
            <p className="text-xs text-slate-300 font-sans">{rating.subtitle}</p>
          </div>

          {/* Score & Telemetry Certificate Card */}
          <div className="p-4 rounded-3xl bg-[#07111e] border-2 border-amber-900/60 space-y-3 shadow-2xl text-left">
            <div className="grid grid-cols-2 gap-3 pb-2.5 border-b border-amber-900/40 divide-x divide-amber-900/40">
              <div>
                <div className="text-[9px] uppercase font-mono-code text-slate-400 font-semibold">
                  TOTAL HONORS
                </div>
                <div className="text-2xl font-black text-white font-mono-code">
                  {totalScore.toLocaleString()}{' '}
                  <span className="text-xs text-amber-400 font-normal">PTS</span>
                </div>
              </div>
              <div className="pl-3">
                <div className="text-[9px] uppercase font-mono-code text-slate-400 font-semibold">
                  FLAGS IDENTIFIED
                </div>
                <div className="text-2xl font-black text-emerald-400 font-mono-code">
                  {history.filter((h) => h.correct).length}
                  <span className="text-sm text-slate-400">
                    /{mode === 'infinite' ? history.length : questions.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Time, Speed & Streak Telemetry */}
            <div className="flex items-center justify-between text-[11px] font-mono-code text-slate-400">
              <div>
                Time: <span className="font-bold text-white">{totalGameTimeRef.current.toFixed(1)}s</span>
              </div>
              <div>
                Avg:{' '}
                <span className="font-bold text-sky-400">
                  {(totalGameTimeRef.current / Math.max(1, history.length)).toFixed(2)}s
                </span>
              </div>
              <div>
                Streak: <span className="font-bold text-amber-400">{maxRoundStreak}🔥</span>
              </div>
            </div>

            {/* Completed Yardarm Pennant Summary */}
            <YardarmRigging
              totalRounds={questions.length}
              currentIndex={questions.length}
              history={history}
              isInfinite={mode === 'infinite'}
              voyageNumber={mode === 'daily' ? currentVoyageNum : null}
              strikes={strikes}
            />

            {/* Codex Progress & Daily Reset Countdown */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] font-mono-code">
              <button
                type="button"
                onClick={() => setShowCodex(true)}
                className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  Codex: {discoveredFlagIds.length}/{FLAGS_DATASET.length}
                  {newlyDiscoveredCount > 0 ? ` (+${newlyDiscoveredCount} new!)` : ''}
                </span>
              </button>

              {mode === 'daily' && !activeDateKey && (
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>
                    Next #{todayVoyageNumber + 1} in{' '}
                    <strong className="text-amber-300">{countdown.formatted}</strong>
                  </span>
                </span>
              )}
            </div>

            {/* 1v1 Challenge Comparison */}
            {mode === 'challenge' && challengeData && (
              <div className="p-3 rounded-2xl bg-indigo-500/15 border border-indigo-400/40 text-xs font-sans">
                {totalScore > challengeData.challengerScore ? (
                  <div className="text-emerald-400 font-bold">
                    🏆 VICTORY! You beat Challenger by{' '}
                    {(totalScore - challengeData.challengerScore).toLocaleString()} pts!
                  </div>
                ) : totalScore === challengeData.challengerScore ? (
                  <div className="text-amber-300 font-bold">
                    🤝 TIE! Both captains scored {totalScore.toLocaleString()} pts!
                  </div>
                ) : (
                  <div className="text-rose-300 font-bold">
                    Challenger won by{' '}
                    {(challengeData.challengerScore - totalScore).toLocaleString()} pts. Rematch or
                    send your own!
                  </div>
                )}
              </div>
            )}
            {mode === 'daily' && (
              <DailyPercentileChart
                game="flagship"
                score={totalScore}
                maxScore={5000}
                isDaily={true}
                accentColor="#fbbf24"
                className="mt-2"
              />
            )}
          </div>

          {/* Viral Share, Challenge & Replay Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleShare()}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black text-xs tracking-wider shadow-lg shadow-amber-500/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <Share2 className="w-4 h-4" />
              SHARE DISPATCH
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCreateChallenge}
                className="py-2.5 px-3 rounded-2xl bg-[#07111e] hover:bg-[#0c1a2d] border border-amber-900/60 hover:border-amber-500/60 text-white font-bold text-[11px] tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
              >
                <Swords className="w-3.5 h-3.5 text-amber-400" />
                1v1 CHALLENGE
              </button>

              <button
                type="button"
                onClick={startInfiniteGame}
                className="py-2.5 px-3 rounded-2xl bg-[#07111e] hover:bg-[#0c1a2d] border border-amber-900/60 hover:border-amber-500/60 text-amber-300 font-bold text-[11px] tracking-wider active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
              >
                <InfinityIcon className="w-3.5 h-3.5" />
                {mode === 'infinite' ? 'PATROL AGAIN' : 'INFINITE PATROL'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setGameOver(false);
                setMode('menu');
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#040810] hover:bg-[#08121f] border border-slate-800 text-slate-300 font-semibold text-xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 font-sans"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Return to Bridge Console
            </button>
          </div>

          {/* High-Yield Game Over Monetization & Cross-Game Retention Stack */}
          <div className="pt-1 space-y-2">
            <AdBanner game="flagship" format="rectangle" onSelectGame={onSelectGame} />
            {!isStandalone && (
              <NextGameDrawer currentGameSlug="flagship" onSelectGame={onSelectGame} />
            )}
          </div>
        </div>
      )}

      {/* Copy / Reward Toast */}
      {copyToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/80 text-amber-200 text-xs font-bold shadow-2xl animate-in fade-in duration-200 z-50 font-mono-code whitespace-nowrap">
          {copyToast}
        </div>
      )}

      {/* Rewarded Video Gate Modal for Extra Infinite Patrol (when H5 Ads is enabled) */}
      {showInfiniteGateModal && (
        <div
          onClick={() => setShowInfiniteGateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#08121f] border border-amber-500/50 rounded-3xl p-5 shadow-2xl space-y-4 font-sans text-slate-100"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono-code font-bold uppercase tracking-widest text-amber-400">
                  Daily Free Patrol Used
                </div>
                <h3 className="text-lg font-black text-white mt-0.5 font-naval">
                  Embark on Another Patrol?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInfiniteGateModal(false)}
                className="p-1 rounded-full text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Watch one short ad to unlock another full Infinite Sea Patrol right now, or go
              unlimited and ad-free across all Minty.red games.
            </p>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleWatchAdForInfinite}
                className="w-full py-3 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Watch Short Ad (+1 Free Patrol)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowInfiniteGateModal(false);
                  openPassModal(
                    'plans',
                    'Unlock unlimited Infinite Sea Patrols, full archives & ad-free play.'
                  );
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Unlock Unlimited (Arcade Pass)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Archive Picker Modal */}
      <GameArchivePicker
        gameSlug="flagship"
        isOpen={showArchive}
        onClose={() => setShowArchive(false)}
        onSelectDate={(date) => startDailyGame(date)}
      />

      {/* Admiralty Flag Codex Modal */}
      <FlagCodexModal
        isOpen={showCodex}
        onClose={() => setShowCodex(false)}
        dataset={FLAGS_DATASET}
        discoveredIds={discoveredFlagIds}
      />
    </GameContainer>
  );
}

// Backwards compatibility export
export const FlagHexGame = FlagshipGame;
