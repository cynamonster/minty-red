// Player persistence & deterministic daily seed generator.
import { trackGameEnd, trackDailyChallenge } from '../analytics/analyticsService';
import { isDevSite } from '../utils/environment';

export function getTodayKey() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

// Simple seeded PRNG (Mulberry32)
export function createPRNG(seed) {
  let s = Math.abs(seed) || 123456789;
  return function() {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailySeed(customDateKey) {
  const key =
    typeof customDateKey === 'string' && customDateKey.trim().length > 0
      ? customDateKey.trim()
      : getTodayKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getGameStats(gameSlug) {
  const raw = localStorage.getItem(`bobby_stats_${gameSlug}`);
  if (!raw) {
    return {
      highScore: 0,
      gamesPlayed: 0,
      totalCorrect: 0,
      currentStreak: 0,
      maxStreak: 0,
      lastPlayedDate: null,
      todayCompleted: false,
    };
  }
  try {
    const data = JSON.parse(raw);
    const today = getTodayKey();
    data.todayCompleted = data.lastPlayedDate === today;
    return data;
  } catch {
    return { highScore: 0, gamesPlayed: 0, currentStreak: 0, maxStreak: 0, todayCompleted: false };
  }
}

export function saveGameScore(gameSlug, score, isDaily = false, correctCount = 0) {
  const stats = getGameStats(gameSlug);
  const today = getTodayKey();

  stats.gamesPlayed += 1;
  stats.totalCorrect = (stats.totalCorrect || 0) + correctCount;
  if (score > stats.highScore) {
    stats.highScore = score;
  }

  if (isDaily) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (stats.lastPlayedDate === yesterday) {
      stats.currentStreak += 1;
    } else if (stats.lastPlayedDate !== today) {
      stats.currentStreak = 1;
    }
    if (stats.currentStreak > (stats.maxStreak || 0)) {
      stats.maxStreak = stats.currentStreak;
    }
    stats.lastPlayedDate = today;
    stats.todayCompleted = true;
  }

  localStorage.setItem(`bobby_stats_${gameSlug}`, JSON.stringify(stats));

  try {
    trackGameEnd(gameSlug, {
      score,
      streak: stats.currentStreak || 0,
      isDaily,
      win: score > 0,
    });

    if (isDaily) {
      trackDailyChallenge(gameSlug, stats.currentStreak || 0, score);
    }
  } catch {}

  return stats;
}

/**
 * Get the number of infinite runs played today by gameSlug
 */
export function getDailyInfinitePlays(gameSlug) {
  const today = getTodayKey();
  const raw = localStorage.getItem(`minty_infinite_${gameSlug}`);
  if (!raw) return 0;
  try {
    const data = JSON.parse(raw);
    if (data.date === today) return data.count || 0;
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Increment and return the updated count of infinite runs played today
 */
export function incrementDailyInfinitePlays(gameSlug) {
  const today = getTodayKey();
  const count = getDailyInfinitePlays(gameSlug) + 1;
  try {
    localStorage.setItem(`minty_infinite_${gameSlug}`, JSON.stringify({ date: today, count }));
  } catch {}
  return count;
}

/**
 * Check whether infinite mode can be played:
 * Free players get 1 free run/day; Pass holders & Dev Mode (?dev=true, ?pass=true) get unlimited.
 */
export function canPlayInfiniteMode(gameSlug, isPassHolder = false) {
  if (isPassHolder || isDevSite()) {
    return { allowed: true, remaining: Infinity, isDev: isDevSite() };
  }
  const plays = getDailyInfinitePlays(gameSlug);
  const remaining = Math.max(0, 1 - plays);
  return { allowed: remaining > 0, remaining };
}

/**
 * Get archive completions map for a game { "2026-10-15": { score: 120, completedAt: ... } }
 */
export function getArchiveHistory(gameSlug) {
  const raw = localStorage.getItem(`minty_archive_${gameSlug}`);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) || {};
    // Strip any corrupted non-date keys (e.g. "[object Object]" from legacy click handlers)
    if (Object.prototype.hasOwnProperty.call(parsed, '[object Object]')) {
      delete parsed['[object Object]'];
      try {
        localStorage.setItem(`minty_archive_${gameSlug}`, JSON.stringify(parsed));
      } catch {}
    }
    return parsed;
  } catch {
    return {};
  }
}

/**
 * Save an archive puzzle completion
 */
export function saveArchiveScore(gameSlug, dateKey, score) {
  const history = getArchiveHistory(gameSlug);
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return history;
  }
  history[dateKey] = {
    score,
    completedAt: Date.now(),
  };
  try {
    localStorage.setItem(`minty_archive_${gameSlug}`, JSON.stringify(history));
  } catch {}
  return history;
}

/**
 * Grant +1 bonus Infinite run for today (earned via verified Rewarded Ad).
 */
export function grantRewardedInfinitePlay(gameSlug) {
  const today = getTodayKey();
  const current = getDailyInfinitePlays(gameSlug);
  const nextCount = Math.max(0, current - 1);
  try {
    localStorage.setItem(`minty_infinite_${gameSlug}`, JSON.stringify({ date: today, count: nextCount }));
  } catch {}
  return nextCount;
}

/**
 * Daily Telemetry Scan usage counter (free users get 1 free daily sample; Pass holders get unlimited).
 */
export function getDailyTelemetryScansUsed(gameSlug) {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(`minty_telemetry_scans_${gameSlug}`);
    if (!raw) return 0;
    const data = JSON.parse(raw);
    return data?.date === today ? data.count || 0 : 0;
  } catch {
    return 0;
  }
}

export function incrementDailyTelemetryScans(gameSlug) {
  const today = getTodayKey();
  const count = getDailyTelemetryScansUsed(gameSlug) + 1;
  try {
    localStorage.setItem(`minty_telemetry_scans_${gameSlug}`, JSON.stringify({ date: today, count }));
  } catch {}
  return count;
}

/**
 * Single-day past archive unlocks (earned via voluntary Rewarded Ad).
 */
export function getUnlockedArchiveDates(gameSlug) {
  try {
    const raw = localStorage.getItem(`minty_archive_unlocked_${gameSlug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isArchiveDateUnlocked(gameSlug, dateKey) {
  return getUnlockedArchiveDates(gameSlug).includes(dateKey);
}

export function unlockArchiveDate(gameSlug, dateKey) {
  const current = new Set(getUnlockedArchiveDates(gameSlug));
  current.add(dateKey);
  const next = Array.from(current);
  try {
    localStorage.setItem(`minty_archive_unlocked_${gameSlug}`, JSON.stringify(next));
  } catch {}
  return next;
}
