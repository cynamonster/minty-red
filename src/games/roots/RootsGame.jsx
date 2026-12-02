import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { SURNAMES_DATASET } from './datasets/surnames';
import { getRegionGeoJsonForSurname } from './datasets/homelandRegions';
import { GameContainer } from '../../shared/components/GameContainer';
import { AdBanner } from '../../shared/components/AdBanner';
import { LeafletMap } from '../../shared/components/LeafletMap';
import {
  extractPolygonRings,
  getClosestPointAndDistance,
  calculateRegionScore,
} from '../../shared/utils/geoJsonScoring';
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
import { GameArchivePicker } from '../../shared/components/GameArchivePicker';
import {
  shareResult,
  generateCanvasBadge,
} from '../../shared/share/shareService';
import { encodeChallenge, decodeChallenge } from '../../shared/challenge/challengeCodec';
import {
  isH5AdsEnabled,
  showRewardedAd,
  showInterstitialAd,
} from '../../shared/ads/h5AdsService';
import { evaluateWarpCheckpointEligibility } from '../../shared/ads/interstitialScheduler';
import { trackMonetizationEvent } from '../../shared/analytics/analyticsService';
import {
  RotateCcw,
  Share2,
  Download,
  Calendar,
  Flame,
  Zap,
  Target,
  ArrowRight,
  Compass,
  Heart,
  Lightbulb,
  Clock,
  Globe,
  Play,
  Crown,
  X,
} from 'lucide-react';

const DAILY_ROUNDS = 7;
const MAX_DAILY_SCORE = DAILY_ROUNDS * 5000;
const ENDLESS_HEARTS_MAX = 3;
const ENDLESS_HEART_THRESHOLD_KM = 2000;
const HINT_COST_MORPHEMES = 500;
const HINT_COST_FAMILY = 1000;
const ROOTS_EPOCH_MS = Date.UTC(2026, 10, 1); // Nov 1, 2026
const SERIF_FONT = { fontFamily: "'Playfair Display', Georgia, serif" };

function getDailyPuzzleNumber() {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(1, Math.floor((todayUtc - ROOTS_EPOCH_MS) / 86_400_000) + 1);
}

function getUtcCountdownString() {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatStructuralMorphemes(morphemes = []) {
  return morphemes
    .map((m) => m.replace(/\s*\([^)]*\)/g, '').trim())
    .filter(Boolean);
}

function getTierEmoji(points) {
  if (points >= 4000) return '🟩';
  if (points >= 2000) return '🟨';
  return '🟥';
}

function loadSavedDailyResult(dateKey) {
  try {
    const raw = localStorage.getItem(`roots_daily_result_${dateKey}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDailyResult(dateKey, payload) {
  try {
    localStorage.setItem(`roots_daily_result_${dateKey}`, JSON.stringify(payload));
  } catch {}
}

function loadAtlasState() {
  try {
    const raw = localStorage.getItem('roots_atlas_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        discovered: Array.isArray(parsed.discovered) ? parsed.discovered : [],
        bestEndlessStreak: parsed.bestEndlessStreak || 0,
      };
    }
  } catch {}
  return { discovered: [], bestEndlessStreak: 0 };
}

function persistAtlasDiscovery(name, endlessStreak = 0) {
  const current = loadAtlasState();
  const discoveredSet = new Set(current.discovered);
  if (name) discoveredSet.add(name);
  const next = {
    discovered: Array.from(discoveredSet),
    bestEndlessStreak: Math.max(current.bestEndlessStreak || 0, endlessStreak),
  };
  try {
    localStorage.setItem('roots_atlas_v1', JSON.stringify(next));
  } catch {}
  return next;
}

function pickNextEndlessSurname(roundNum, usedNamesSet) {
  const targetTier = roundNum < 3 ? 'common' : roundNum < 8 ? 'regional' : 'deep';
  let candidates = SURNAMES_DATASET.filter(
    (s) => s.difficulty === targetTier && !usedNamesSet.has(s.name)
  );
  if (candidates.length === 0) {
    candidates = SURNAMES_DATASET.filter((s) => !usedNamesSet.has(s.name));
  }
  if (candidates.length === 0) {
    usedNamesSet.clear();
    candidates = SURNAMES_DATASET;
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  usedNamesSet.add(picked.name);
  return picked;
}

export function RootsGame({ onHome, onSelectGame, challengeCode, isStandalone = false }) {
  const [mode, setMode] = useState('menu'); // 'menu' | 'daily' | 'endless' | 'challenge'
  const { isPassHolder, openPassModal } = useArcadePass();
  const [showArchive, setShowArchive] = useState(false);
  const [activeDateKey, setActiveDateKey] = useState(null);
  const [stats, setStats] = useState(() => getGameStats('roots'));
  const [atlas, setAtlas] = useState(() => loadAtlasState());
  const [challengeData, setChallengeData] = useState(null);
  const [showEndlessGateModal, setShowEndlessGateModal] = useState(false);
  const [countdown, setCountdown] = useState(() => getUtcCountdownString());

  // Active game state
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [hearts, setHearts] = useState(ENDLESS_HEARTS_MAX);
  const [endlessStreak, setEndlessStreak] = useState(0);
  const [usedMorphemeHint, setUsedMorphemeHint] = useState(false);
  const [usedFamilyHint, setUsedFamilyHint] = useState(false);
  const [userPin, setUserPin] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [roundResult, setRoundResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(null);

  const totalGameTimeRef = useRef(0);
  const roundStartTimeRef = useRef(0);
  const endlessUsedRef = useRef(new Set());
  const isFirstSessionRef = useRef(stats.gamesPlayed === 0);
  const interstitialSchedulerRef = useRef({
    runStartAt: 0,
    adsShownInRun: 0,
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    deferredFromStruggle: false,
    deferredSectorsCount: 0,
  });

  useEffect(() => {
    if (!gameOver || mode !== 'daily' || activeDateKey) return;
    const timer = setInterval(() => {
      setCountdown(getUtcCountdownString());
    }, 1000);
    return () => clearInterval(timer);
  }, [gameOver, mode, activeDateKey]);

  const resetRoundState = useCallback(() => {
    setUserPin(null);
    setIsLocked(false);
    setRoundResult(null);
    setUsedMorphemeHint(false);
    setUsedFamilyHint(false);
    roundStartTimeRef.current = Date.now();
  }, []);

  const startSeededRun = useCallback(
    (seed, nextMode, customDateKey = null) => {
      const prng = createPRNG(seed);
      const pool = [...SURNAMES_DATASET];
      const selected = [];
      for (let i = 0; i < DAILY_ROUNDS; i++) {
        const idx = Math.floor(prng() * pool.length);
        selected.push(pool.splice(idx, 1)[0]);
      }

      setActiveDateKey(customDateKey);
      setQuestions(selected);
      setCurrentIndex(0);
      setTotalScore(0);
      setHistory([]);
      setGameOver(false);
      setShowConfetti(false);
      totalGameTimeRef.current = 0;
      resetRoundState();
      setMode(nextMode);
    },
    [resetRoundState]
  );

  useEffect(() => {
    if (challengeCode) {
      const decoded = decodeChallenge(challengeCode);
      if (decoded && decoded.gameSlug === 'roots') {
        setChallengeData(decoded);
        startSeededRun(decoded.seed, 'challenge', null);
      }
    }
  }, [challengeCode, startSeededRun]);

  const startDailyGame = (customDateKey = null) => {
    soundEngine.playTap();
    if (!customDateKey) {
      const todayKey = getTodayKey();
      const freshStats = getGameStats('roots');
      const savedToday = loadSavedDailyResult(todayKey);
      if (freshStats.todayCompleted && savedToday) {
        setActiveDateKey(null);
        setHistory(savedToday.history || []);
        setTotalScore(savedToday.totalScore || 0);
        setGameOver(true);
        setShowConfetti(false);
        setMode('daily');
        return;
      }
    }
    const seed = getDailySeed(customDateKey);
    startSeededRun(seed, 'daily', customDateKey);
  };

  const beginEndlessSession = useCallback(() => {
    setActiveDateKey(null);
    endlessUsedRef.current = new Set();
    const firstSurname = pickNextEndlessSurname(0, endlessUsedRef.current);

    interstitialSchedulerRef.current = {
      ...interstitialSchedulerRef.current,
      runStartAt: Date.now(),
      adsShownInRun: 0,
      lastInterstitialAt: 0,
      deferredFromStruggle: false,
      deferredSectorsCount: 0,
    };

    setQuestions([firstSurname]);
    setCurrentIndex(0);
    setTotalScore(0);
    setHearts(ENDLESS_HEARTS_MAX);
    setEndlessStreak(0);
    setHistory([]);
    setGameOver(false);
    setShowConfetti(false);
    totalGameTimeRef.current = 0;
    resetRoundState();
    setMode('endless');
  }, [resetRoundState]);

  const startEndlessGame = () => {
    soundEngine.playTap();
    if (!isStandalone) {
      const check = canPlayInfiniteMode('roots', isPassHolder);
      if (!check.allowed) {
        if (isH5AdsEnabled({ isPassHolder, isStandalone })) {
          setShowEndlessGateModal(true);
          return;
        }
        openPassModal(
          'plans',
          "You've used today's free Endless Migration Streak. Unlock unlimited runs, past daily archives & ad-free play with the Arcade Pass."
        );
        return;
      }
      incrementDailyInfinitePlays('roots');
    }
    beginEndlessSession();
  };

  const handleWatchAdForEndless = () => {
    setShowEndlessGateModal(false);
    showRewardedAd({
      name: 'roots_extra_endless',
      isPassHolder,
      isStandalone,
      onReward: () => {
        grantRewardedInfinitePlay('roots');
        interstitialSchedulerRef.current.lastRewardedAt = Date.now();
        incrementDailyInfinitePlays('roots');
        trackMonetizationEvent('roots_endless_rewarded', { source: 'rewarded_ad' });
        beginEndlessSession();
      },
      onUnavailable: () => {
        openPassModal(
          'plans',
          'Unlock unlimited Endless Migration Streak runs & ad-free play with the Minty Arcade Pass.'
        );
      },
    });
  };

  const currentQ = questions[currentIndex];

  const currentRegions = useMemo(
    () => getRegionGeoJsonForSurname(currentQ),
    [currentQ]
  );

  const handleLockInGuess = () => {
    if (!userPin || isLocked || !currentQ) return;
    soundEngine.playTap();

    const elapsed = (Date.now() - roundStartTimeRef.current) / 1000;
    totalGameTimeRef.current += elapsed;

    const targetRings = extractPolygonRings(currentRegions.homelandGeoJson);
    const { distanceKm, closestPoint, isInsideCore } = getClosestPointAndDistance(
      userPin.lat,
      userPin.lng,
      targetRings,
      { lat: currentQ.lat, lng: currentQ.lng }
    );

    const rawPoints = calculateRegionScore(distanceKm);
    const hintPenalty =
      (usedMorphemeHint ? HINT_COST_MORPHEMES : 0) +
      (usedFamilyHint ? HINT_COST_FAMILY : 0);
    const points = Math.max(0, rawPoints - hintPenalty);

    const lostHeart = mode === 'endless' && distanceKm > ENDLESS_HEART_THRESHOLD_KM;
    const nextHearts = lostHeart ? Math.max(0, hearts - 1) : hearts;
    const nextEndlessStreak = mode === 'endless' && !lostHeart ? endlessStreak + 1 : endlessStreak;

    if (lostHeart) {
      soundEngine.playWrong();
      setHearts(nextHearts);
    } else if (points >= 3500) {
      soundEngine.playCorrect();
      if (mode === 'endless') setEndlessStreak(nextEndlessStreak);
    } else if (points >= 1500) {
      soundEngine.playTap();
      if (mode === 'endless') setEndlessStreak(nextEndlessStreak);
    } else {
      soundEngine.playWrong();
    }

    const updatedAtlas = persistAtlasDiscovery(currentQ.name, nextEndlessStreak);
    setAtlas(updatedAtlas);

    setIsLocked(true);
    setRoundResult({
      distanceKm,
      closestPoint,
      isInsideRegion: isInsideCore,
      points,
      hintPenalty,
      lostHeart,
      regionName: currentRegions.regionName,
    });

    const newHistoryEntry = {
      name: currentQ.name,
      homeland: currentQ.homeland,
      origin: currentQ.origin,
      distanceKm,
      points,
      emoji: getTierEmoji(points),
      correct: points >= 3000,
    };
    setHistory((prev) => [...prev, newHistoryEntry]);
    setTotalScore((s) => s + points);
  };

  const finishGame = (finalHistory, finalScore) => {
    setGameOver(true);
    if (activeDateKey) {
      saveArchiveScore('roots', activeDateKey, finalScore);
    } else if (mode === 'daily') {
      const todayKey = getTodayKey();
      saveDailyResult(todayKey, {
        dateKey: todayKey,
        totalScore: finalScore,
        history: finalHistory,
      });
      const updated = saveGameScore(
        'roots',
        finalScore,
        true,
        finalHistory.filter((h) => h.correct).length
      );
      setStats(updated);
    } else if (mode === 'endless') {
      const updated = saveGameScore('roots', finalScore, false, endlessStreak);
      setStats(updated);
    }

    if (finalScore >= Math.round(MAX_DAILY_SCORE * 0.72) || (mode === 'endless' && endlessStreak >= 8)) {
      soundEngine.playStreak();
      setShowConfetti(true);
    }
  };

  const advanceToNextEndlessRound = () => {
    const nextIndex = currentIndex + 1;
    const nextQ = pickNextEndlessSurname(nextIndex, endlessUsedRef.current);
    setQuestions((prev) => [...prev, nextQ]);
    setCurrentIndex(nextIndex);
    resetRoundState();
  };

  const handleNextRound = () => {
    soundEngine.playTap();
    if (mode === 'endless') {
      if (hearts <= 0) {
        finishGame(history, totalScore);
        return;
      }

      const clearedCount = currentIndex + 1;
      const h5Active = isH5AdsEnabled({ isPassHolder, isStandalone });
      if (h5Active && clearedCount >= 3 && clearedCount % 3 === 0) {
        const lastLostHeart = Boolean(roundResult?.lostHeart);
        const evaluation = evaluateWarpCheckpointEligibility(
          interstitialSchedulerRef.current,
          {
            now: Date.now(),
            mode: 'infinite',
            isFirstSession: isFirstSessionRef.current,
            isPassHolder,
            isStandalone,
            h5Enabled: h5Active,
            sectorsCleared: clearedCount,
            attemptsOnClearedSector: lastLostHeart ? 6 : 1,
          }
        );
        interstitialSchedulerRef.current = evaluation.nextState;
        if (evaluation.eligible) {
          showInterstitialAd({
            name: 'roots_endless_checkpoint',
            type: 'next',
            isPassHolder,
            isStandalone,
            onDone: () => {
              advanceToNextEndlessRound();
            },
          });
          return;
        }
      }

      advanceToNextEndlessRound();
      return;
    }

    const isLast = currentIndex + 1 >= questions.length;
    if (isLast) {
      finishGame(history, totalScore);
    } else {
      setCurrentIndex((i) => i + 1);
      resetRoundState();
    }
  };

  const handleShare = async () => {
    soundEngine.playTap();
    const challenge =
      mode === 'endless'
        ? null
        : encodeChallenge(
            'roots',
            activeDateKey ? getDailySeed(activeDateKey) : getDailySeed(),
            totalScore,
            totalGameTimeRef.current
          );
    const avgDistance =
      history.length > 0
        ? Math.round(history.reduce((acc, h) => acc + h.distanceKm, 0) / history.length)
        : 0;

    const puzzleNum = getDailyPuzzleNumber();
    const label =
      mode === 'endless'
        ? `Roots Endless (${endlessStreak} Streak)`
        : `Roots #${puzzleNum}`;

    const res = await shareResult({
      gameTitle: label,
      score: totalScore,
      total: mode === 'endless' ? `${history.length} rds` : MAX_DAILY_SCORE,
      showTime: false,
      subtitle: `Avg ${avgDistance} km`,
      streak: stats.currentStreak,
      history,
      challengeCode: challenge,
    });

    if (res.method === 'clipboard') {
      setCopyFeedback(`Copied score: ${totalScore.toLocaleString()} pts (Avg ${avgDistance} km)!`);
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  };

  const handleDownloadBadge = () => {
    soundEngine.playTap();
    const avgDistance =
      history.length > 0
        ? Math.round(history.reduce((acc, h) => acc + h.distanceKm, 0) / history.length)
        : 0;
    const rankTitle =
      totalScore >= Math.round(MAX_DAILY_SCORE * 0.8)
        ? 'Etymology Scholar 👑'
        : totalScore >= Math.round(MAX_DAILY_SCORE * 0.56)
        ? 'Linguistics Scout 🔍'
        : 'Curious Novice 🌱';
    const dataUrl = generateCanvasBadge({
      gameTitle: 'Roots: Surname Origins',
      score: totalScore,
      total: mode === 'endless' ? `${history.length} rds` : MAX_DAILY_SCORE,
      showTime: false,
      subtitle: `Avg ${avgDistance} km`,
      rankTitle,
      history,
    });
    const link = document.createElement('a');
    link.download = `roots-score-${totalScore}pts.png`;
    link.href = dataUrl;
    link.click();
  };

  const railGame = isStandalone ? null : 'roots';

  // MENU — Mid-Century Cartographic
  if (mode === 'menu') {
    const puzzleNum = getDailyPuzzleNumber();
    return (
      <GameContainer
        title="Roots"
        subtitle="Cartographic Etymology"
        streak={stats.currentStreak}
        onHome={onHome}
        theme="cartographic"
        desktopRailGame={railGame}
        className="bg-[#0d1b2a] text-[#f4f1ea] select-none"
      >
        <div className="flex-1 w-full flex flex-col items-center justify-between py-4">
          <div className="w-full text-center mt-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#13263b] border border-[#2c4766] text-[#f4a261] font-mono text-[11px] font-bold mb-3 uppercase tracking-wider">
              <Compass className="w-3.5 h-3.5 text-[#e76f51]" />
              Daily #{puzzleNum} • {SURNAMES_DATASET.length} Surnames
            </div>
            <h2
              className="text-4xl font-black text-[#f8f5ee] tracking-tight leading-tight"
              style={SERIF_FONT}
            >
              Trace Your Surname&apos;s Homeland
            </h2>
            <p className="text-xs text-[#8da9c4] mt-2 max-w-xs mx-auto leading-relaxed">
              Pinpoint cultural homeland regions on the Prussian Ink Atlas. Inside the region earns a full 5,000 points.
            </p>
          </div>

          <div className="w-full flex flex-col gap-3 my-auto">
            <button
              onClick={() => startDailyGame(null)}
              className="w-full p-4 rounded-2xl bg-[#13263b] border border-[#e76f51]/60 hover:border-[#e76f51] active:scale-[0.98] transition-all text-left shadow-lg"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#e76f51]/15 text-[#e76f51] border border-[#e76f51]/40">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-base font-extrabold text-[#f8f5ee] flex items-center gap-2">
                    Daily 5 Surnames
                    {stats.todayCompleted && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#e76f51]/20 text-[#f4a261] font-bold uppercase">
                        View Results
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#8da9c4]">
                    {stats.todayCompleted
                      ? 'Today’s atlas complete. Check breakdown & countdown.'
                      : `${DAILY_ROUNDS} global names. Maximum ${MAX_DAILY_SCORE.toLocaleString()} points.`}
                  </div>
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono text-[#8da9c4] flex items-center gap-1">
                <Globe className="w-3 h-3 text-[#f4a261]" />
                Atlas: {atlas.discovered.length} / {SURNAMES_DATASET.length}
              </span>
              <button
                type="button"
                onClick={() => setShowArchive(true)}
                className="px-2.5 py-1 rounded-lg bg-[#13263b] border border-[#2c4766] hover:border-[#e76f51]/60 text-[#f4a261] text-[10px] font-mono font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
              >
                <Calendar className="w-3 h-3 text-[#e76f51]" />
                <span>Daily Archive</span>
              </button>
            </div>

            <button
              onClick={startEndlessGame}
              className="w-full p-4 rounded-2xl bg-[#13263b] border border-[#2c4766] hover:border-[#f4a261]/70 active:scale-[0.98] transition-all text-left shadow-lg"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#1b334d] text-[#f4a261] border border-[#355478]">
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-base font-extrabold text-[#f8f5ee] flex items-center gap-2">
                    Endless Migration Streak
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#1b334d] text-[#f4a261] border border-[#355478] font-bold">
                      3 Hearts
                    </span>
                  </div>
                  <div className="text-xs text-[#8da9c4]">
                    Escalating rarity. Stay within 2,000 km of the homeland border.
                  </div>
                </div>
              </div>
            </button>
          </div>

          <div className="w-full grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#13263b]/80 border border-[#243b55] text-center">
            <div>
              <div className="text-[10px] font-mono uppercase text-[#8da9c4]">Streak</div>
              <div className="text-lg font-black text-[#f4a261] flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 fill-[#e76f51] text-[#e76f51]" />
                {stats.currentStreak}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-[#8da9c4]">Best Score</div>
              <div className="text-lg font-black text-[#f8f5ee]">
                {stats.highScore ? `${stats.highScore.toLocaleString()}` : '0'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-[#8da9c4]">Best Run</div>
              <div className="text-lg font-black text-[#e76f51]">
                {atlas.bestEndlessStreak} rds
              </div>
            </div>
          </div>

          <div className="w-full pt-3">
            <AdBanner game="roots" onSelectGame={onSelectGame} />
          </div>

          <GameArchivePicker
            gameSlug="roots"
            isOpen={showArchive}
            onClose={() => setShowArchive(false)}
            onSelectDate={(date) => startDailyGame(date)}
          />

          {showEndlessGateModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08111c]/85 backdrop-blur-sm p-4">
              <div className="w-full max-w-sm rounded-2xl bg-[#13263b] border border-[#2c4766] p-5 shadow-2xl relative">
                <button
                  type="button"
                  onClick={() => setShowEndlessGateModal(false)}
                  className="absolute top-3 right-3 p-1.5 rounded-lg text-[#8da9c4] hover:text-[#f4f1ea] hover:bg-[#1b334d]"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#f4a261] mb-1">
                  Daily Free Run Used
                </div>
                <h3 className="text-xl font-black text-[#f8f5ee]" style={SERIF_FONT}>
                  Continue Endless Migration?
                </h3>
                <p className="text-xs text-[#8da9c4] mt-1.5 leading-relaxed">
                  Watch a short ad to unlock another Endless Migration Streak run right now, or unlock unlimited ad-free runs with the Arcade Pass.
                </p>
                <div className="flex flex-col gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={handleWatchAdForEndless}
                    className="w-full py-3 px-4 rounded-xl bg-[#e76f51] hover:bg-[#f07d60] text-[#0d1b2a] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <Play className="w-4 h-4 fill-[#0d1b2a]" />
                    Watch Short Ad to Play Free
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowEndlessGateModal(false);
                      openPassModal(
                        'plans',
                        'Unlock unlimited Endless runs, past daily archives & ad-free play.'
                      );
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#1b334d] hover:bg-[#244363] border border-[#355478] text-[#f4f1ea] font-bold text-xs flex items-center justify-center gap-2 transition-all"
                  >
                    <Crown className="w-4 h-4 text-[#f4a261]" />
                    Unlock Unlimited (Arcade Pass)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </GameContainer>
    );
  }

  // GAME OVER — Mid-Century Cartographic
  if (gameOver) {
    const avgDistance =
      history.length > 0
        ? Math.round(history.reduce((acc, h) => acc + h.distanceKm, 0) / history.length)
        : 0;
    const isDailyRun = mode === 'daily' && !activeDateKey;

    return (
      <GameContainer
        title="Roots"
        subtitle={mode === 'endless' ? 'Endless Summary' : `Daily #${getDailyPuzzleNumber()}`}
        streak={stats.currentStreak}
        onHome={() => setMode('menu')}
        showConfetti={showConfetti}
        theme="cartographic"
        desktopRailGame={railGame}
        className="bg-[#0d1b2a] text-[#f4f1ea] select-none"
      >
        <div className="flex-1 w-full flex flex-col items-center justify-between py-2">
          <div className="w-full text-center mt-1">
            <h2
              className="text-2xl font-black text-[#f8f5ee] tracking-tight"
              style={SERIF_FONT}
            >
              {mode === 'endless'
                ? `${endlessStreak} Round Migration Streak!`
                : totalScore >= Math.round(MAX_DAILY_SCORE * 0.8)
                ? 'Master Cartographer!'
                : totalScore >= Math.round(MAX_DAILY_SCORE * 0.48)
                ? 'Sharp Etymology Sense!'
                : 'Keep Charting!'}
            </h2>

            <div className="mt-3 p-4 rounded-2xl bg-[#13263b] border border-[#2c4766] shadow-xl">
              <div className="text-4xl font-black text-[#f4a261] tracking-tight">
                {totalScore.toLocaleString()}{' '}
                <span className="text-xl text-[#8da9c4] font-semibold">
                  {mode === 'endless' ? 'pts' : `/ ${MAX_DAILY_SCORE.toLocaleString()}`}
                </span>
              </div>
              <div className="text-xs font-mono text-[#8da9c4] mt-1 flex items-center justify-center gap-1">
                <Target className="w-3.5 h-3.5 text-[#e76f51]" />
                Avg Border Error: <strong className="text-[#f4f1ea]">{avgDistance} km</strong>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 my-2.5 text-lg">
                {history.map((h, i) => (
                  <span key={i}>{h.emoji || getTierEmoji(h.points)}</span>
                ))}
              </div>

              {isDailyRun && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1b334d] border border-[#355478] text-[11px] font-mono text-[#f4f1ea] mb-3">
                  <Clock className="w-3 h-3 text-[#e76f51]" />
                  Next Daily in {countdown}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 mt-1">
                <button
                  onClick={handleShare}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#e76f51] hover:bg-[#f07d60] active:scale-[0.98] text-[#0d1b2a] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md"
                >
                  <Share2 className="w-4 h-4" />
                  Share Score
                </button>
                <button
                  onClick={handleDownloadBadge}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#1b334d] hover:bg-[#244363] active:scale-[0.98] text-[#f4f1ea] font-bold text-xs flex items-center justify-center gap-1.5 transition-all border border-[#355478]"
                >
                  <Download className="w-4 h-4" />
                  Save Badge
                </button>
              </div>

              {copyFeedback && (
                <div className="text-[11px] font-mono text-[#f4a261] font-semibold mt-2 animate-pulse">
                  {copyFeedback}
                </div>
              )}
            </div>

            <div className="w-full mt-3 text-left">
              <div className="text-[11px] font-mono font-bold text-[#8da9c4] uppercase tracking-wider mb-1.5">
                Etymology Ledger
              </div>
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                {history.map((h, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-[#13263b] border border-[#243b55] text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#f8f5ee]" style={SERIF_FONT}>
                        {h.name}
                      </div>
                      <div className="text-[10px] text-[#8da9c4]">{h.homeland}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-[#f4a261]">+{h.points} pts</div>
                      <div className="text-[10px] font-mono text-[#8da9c4]">
                        {h.distanceKm === 0 ? 'Inside Region' : `${h.distanceKm} km off`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="w-full pt-2">
            <AdBanner game="roots" onSelectGame={onSelectGame} />
          </div>

          <button
            onClick={() => setMode('menu')}
            className="w-full mt-2 py-3 rounded-xl bg-[#13263b] hover:bg-[#1b334d] active:scale-[0.98] border border-[#2c4766] font-bold text-xs text-[#f4f1ea] flex items-center justify-center gap-2 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            Back to Menu
          </button>
        </div>
      </GameContainer>
    );
  }

  const structuralMorphemes = formatStructuralMorphemes(currentQ?.morphemes);
  const subtitleText =
    mode === 'endless'
      ? `Round ${currentIndex + 1} • ${totalScore.toLocaleString()} pts`
      : `Round ${currentIndex + 1} of ${questions.length} • ${totalScore.toLocaleString()} pts`;

  // ACTIVE GAMEPLAY — Mid-Century Cartographic + Vintage Cream LeafletMap
  return (
    <GameContainer
      title="Roots"
      subtitle={subtitleText}
      streak={stats.currentStreak}
      onHome={() => setMode('menu')}
      theme="cartographic"
      desktopRailGame={railGame}
      className="bg-[#0d1b2a] text-[#f4f1ea] select-none"
    >
      <div className="flex-1 w-full flex flex-col justify-between items-center gap-2.5">
        {/* Surname Hero Card */}
        <div className="w-full p-3.5 rounded-2xl bg-[#13263b] border border-[#2c4766] shadow-xl text-center relative overflow-hidden">
          <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-widest mb-1">
            <span className="text-[#e76f51] flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              Origin Region
            </span>
            {mode === 'endless' && (
              <span className="flex items-center gap-1" aria-label={`Hearts: ${hearts}`}>
                {Array.from({ length: ENDLESS_HEARTS_MAX }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-3.5 h-3.5 ${
                      idx < hearts
                        ? 'fill-[#e76f51] text-[#e76f51]'
                        : 'text-[#243b55]'
                    }`}
                  />
                ))}
              </span>
            )}
          </div>

          <h3
            className="text-3xl font-black text-[#f8f5ee] tracking-tight break-words"
            style={SERIF_FONT}
          >
            {currentQ?.name}
          </h3>

          {/* Pre-Lock Skill Hints */}
          {!isLocked && (
            <div className="mt-2.5 flex flex-col items-center gap-1.5">
              {usedMorphemeHint && structuralMorphemes.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {structuralMorphemes.map((token, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-[#1b334d] border border-[#355478] text-[#f4a261] font-mono font-medium"
                    >
                      {token}
                    </span>
                  ))}
                </div>
              )}

              {usedFamilyHint && (
                <div className="text-[11px] px-2.5 py-0.5 rounded-lg bg-[#1b334d] border border-[#355478] text-[#dbe7f3] font-mono font-semibold">
                  {currentQ?.origin} • {currentQ?.era}
                </div>
              )}

              {(!usedMorphemeHint || !usedFamilyHint) && (
                <div className="flex items-center justify-center gap-2 mt-0.5">
                  {!usedMorphemeHint && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setUsedMorphemeHint(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#1b334d] hover:bg-[#244363] border border-[#355478] text-[10px] font-mono font-bold text-[#f4a261] flex items-center gap-1 transition-all active:scale-95"
                    >
                      <Lightbulb className="w-3 h-3" />
                      Morphemes (-{HINT_COST_MORPHEMES})
                    </button>
                  )}
                  {!usedFamilyHint && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setUsedFamilyHint(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#1b334d] hover:bg-[#244363] border border-[#355478] text-[10px] font-mono font-bold text-[#dbe7f3] flex items-center gap-1 transition-all active:scale-95"
                    >
                      <Lightbulb className="w-3 h-3" />
                      Family &amp; Era (-{HINT_COST_FAMILY})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Post-Lock Compact Etymology Reveal */}
          {isLocked && roundResult && (
            <div className="mt-2.5 pt-2.5 border-t border-[#243b55] animate-fadeIn text-left">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#f4a261] uppercase">
                    {currentQ?.homeland}
                  </div>
                  <div className="text-[10px] font-mono text-[#8da9c4]">
                    {currentQ?.origin} • {currentQ?.era}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-[#e76f51]">
                    +{roundResult.points} pts
                  </div>
                  <div className="text-[10px] font-mono text-[#8da9c4]">
                    {roundResult.isInsideRegion
                      ? 'Inside Region'
                      : `${roundResult.distanceKm} km off`}
                    {roundResult.lostHeart && (
                      <span className="text-[#e76f51] font-bold ml-1">(-1 ❤️)</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 mt-1.5">
                {currentQ?.morphemes?.map((m, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-[#1b334d] border border-[#355478] text-[#f4f1ea] font-medium"
                  >
                    {m}
                  </span>
                ))}
              </div>

              <p className="text-[11px] text-[#dbe7f3] mt-1.5 leading-snug">
                {currentQ?.meaning}
              </p>
            </div>
          )}
        </div>

        {/* Interactive Prussian Ink Leaflet Map with GeoJSON Regions */}
        <div className="w-full flex-1 flex flex-col justify-center min-h-[240px]">
          <LeafletMap
            theme="prussian-ink"
            userPin={userPin}
            onPinChange={(coords) => setUserPin(coords)}
            isLocked={isLocked}
            targetGeoJson={currentRegions.homelandGeoJson}
            familyGeoJson={currentRegions.familyGeoJson}
            closestPoint={roundResult?.closestPoint}
            distanceKm={roundResult?.distanceKm}
            isInsideRegion={Boolean(roundResult?.isInsideRegion)}
          />
        </div>

        {/* Bottom Control Bar */}
        <div className="w-full">
          {!isLocked ? (
            <button
              disabled={!userPin}
              onClick={handleLockInGuess}
              className={`w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg ${
                userPin
                  ? 'bg-[#e76f51] hover:bg-[#f07d60] text-[#0d1b2a] active:scale-[0.98]'
                  : 'bg-[#13263b] border border-[#243b55] text-[#55718c] cursor-not-allowed'
              }`}
            >
              <Target className="w-4 h-4" />
              <span>{userPin ? 'Lock In Region Guess' : 'Tap Atlas to Place Pin'}</span>
            </button>
          ) : (
            <button
              onClick={handleNextRound}
              className="w-full py-3.5 rounded-xl bg-[#e76f51] hover:bg-[#f07d60] text-[#0d1b2a] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-lg"
            >
              <span>
                {mode === 'endless'
                  ? hearts <= 0
                    ? 'View Streak Summary'
                    : 'Next Surname'
                  : currentIndex + 1 >= questions.length
                  ? 'View Final Score'
                  : 'Next Round'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <div className="w-full pt-2">
            <AdBanner game="roots" onSelectGame={onSelectGame} />
          </div>
        </div>
      </div>
    </GameContainer>
  );
}
