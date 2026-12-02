// Pure, deterministic Flagship v3 helpers (zero DOM dependencies for Node unit testing).

export const ROUND_TIME_SECONDS = 25;
export const DAILY_ROUNDS = 5;
export const INFINITE_MAX_STRIKES = 3;
export const FAST_SOLVE_THRESHOLD_SECONDS = 4.0;

export const CLUE_COSTS = {
  region: 200,
  layout: 350,
};

// Launch epoch aligned with GameArchivePicker (Jan 1, 2026 UTC = Voyage #1)
const FLAGSHIP_EPOCH_UTC = Date.UTC(2026, 0, 1);
const MS_PER_DAY = 86_400_000;

export const DIFFICULTY_TIERS = {
  1: { label: 'T1 ICONIC', short: 'T1', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  2: { label: 'T2 CLASSIC', short: 'T2', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40' },
  3: { label: 'T3 VOYAGER', short: 'T3', badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40' },
  4: { label: 'T4 TRICKY', short: 'T4', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  5: { label: 'T5 BOSS', short: 'T5', badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
};

export function getDifficultyTierMeta(tier = 3) {
  return DIFFICULTY_TIERS[tier] || DIFFICULTY_TIERS[3];
}

/**
 * Computes canonical 1-indexed Daily Voyage number (e.g. #335 on 2026-12-01).
 */
export function getVoyageNumber(dateKey = null) {
  let targetUtcMs;
  if (typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())) {
    const [y, m, d] = dateKey.trim().split('-').map(Number);
    targetUtcMs = Date.UTC(y, m - 1, d);
  } else {
    const now = new Date();
    targetUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
  return Math.max(1, Math.floor((targetUtcMs - FLAGSHIP_EPOCH_UTC) / MS_PER_DAY) + 1);
}

/**
 * Returns remaining hours/minutes/seconds until next UTC midnight daily reset.
 */
export function getUtcCountdownParts(nowMs = Date.now()) {
  const now = new Date(nowMs);
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return {
    hours,
    minutes,
    seconds,
    formatted: `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`,
  };
}

/**
 * Calculates points for a round: 500 base + up to 500 speed bonus, minus optional clue penalties.
 * Correct answers with clues still award at least 150 points so tactical deduction feels rewarding.
 */
export function calculateRoundPoints({
  isCorrect,
  elapsed,
  maxTime = ROUND_TIME_SECONDS,
  usedRegionClue = false,
  usedLayoutClue = false,
}) {
  if (!isCorrect) return 0;
  const speedFraction = Math.max(0, Math.min(1, (maxTime - elapsed) / maxTime));
  const rawPoints = Math.round(500 + 500 * speedFraction);
  const penalty =
    (usedRegionClue ? CLUE_COSTS.region : 0) + (usedLayoutClue ? CLUE_COSTS.layout : 0);
  return Math.max(150, rawPoints - penalty);
}

/**
 * Maritime Honor Rating Tier based on mode & accuracy.
 */
export function getFlagshipRating({ mode, correctCount, totalCount }) {
  if (mode === 'infinite') {
    if (correctCount >= 25) return { title: 'Fleet Admiral', subtitle: 'Master of the Seven Seas', color: 'text-amber-400' };
    if (correctCount >= 15) return { title: 'Commodore', subtitle: 'Master Signalman', color: 'text-emerald-400' };
    if (correctCount >= 10) return { title: 'Navigator', subtitle: 'Palette Adept', color: 'text-sky-400' };
    if (correctCount >= 5) return { title: 'Helmsman', subtitle: 'Color Scout', color: 'text-indigo-400' };
    return { title: 'Deckhand', subtitle: 'Flag Cadet', color: 'text-slate-400' };
  }
  const safeTotal = Math.max(1, totalCount || DAILY_ROUNDS);
  const ratio = correctCount / safeTotal;
  if (ratio === 1) return { title: 'Fleet Admiral', subtitle: 'Dressed Ship Perfection', color: 'text-amber-400' };
  if (ratio >= 0.8) return { title: 'Commodore', subtitle: 'Master Signalman', color: 'text-emerald-400' };
  if (ratio >= 0.6) return { title: 'Navigator', subtitle: 'Palette Adept', color: 'text-sky-400' };
  if (ratio >= 0.4) return { title: 'Helmsman', subtitle: 'Color Scout', color: 'text-indigo-400' };
  return { title: 'Deckhand', subtitle: 'Flag Cadet', color: 'text-slate-400' };
}

/**
 * Formats a high-CTR spoiler-free share card for Daily, Archive, Challenge, and Infinite runs.
 * Symbol key: ⚡🟩 fast clean solve (<=4s), 🟩 clean solve, 🟨 solved with clue, 🟥 missed/timeout.
 */
export function formatFlagshipShareText({
  mode,
  voyageNumber,
  totalScore,
  totalTime,
  streak = 0,
  history = [],
  challengeUrl,
}) {
  const correctCount = history.filter((h) => h.correct).length;
  const totalCount = mode === 'infinite' ? history.length : Math.max(DAILY_ROUNDS, history.length);
  const rating = getFlagshipRating({ mode, correctCount, totalCount });

  const emojiBlocks = history
    .map((h) => {
      if (!h.correct) return '🟥';
      if (h.usedClue) return '🟨';
      if (typeof h.timeSpent === 'number' && h.timeSpent <= FAST_SOLVE_THRESHOLD_SECONDS) {
        return '⚡🟩';
      }
      return '🟩';
    })
    .join(' ');

  const lines = [];
  if (mode === 'infinite') {
    lines.push(`⚓ FLAGSHIP // Infinite Patrol — ${correctCount} Flags (${totalScore.toLocaleString()} pts)`);
    lines.push(emojiBlocks);
    lines.push(`Rank: ${rating.title} • Time: ${totalTime.toFixed(1)}s`);
  } else {
    const header =
      mode === 'daily'
        ? `⚓ FLAGSHIP #${voyageNumber} — ${correctCount}/${totalCount} (${totalScore.toLocaleString()} pts • ${totalTime.toFixed(1)}s)`
        : `⚓ FLAGSHIP 1v1 — ${correctCount}/${totalCount} (${totalScore.toLocaleString()} pts • ${totalTime.toFixed(1)}s)`;
    lines.push(header);
    lines.push(emojiBlocks);
    const metaParts = [`Rank: ${rating.title}`];
    if (streak > 1 && mode === 'daily') {
      metaParts.push(`🔥 ${streak} Day Streak`);
    }
    lines.push(metaParts.join(' • '));
  }

  lines.push(`Beat my exact flags 👉 ${challengeUrl}`);
  return lines.join('\n');
}

// ============================================================================
// Safe LocalStorage Helpers (Flag Codex + Official Daily Dispatch + Accessibility)
// ============================================================================

const CODEX_STORAGE_KEY = 'flagship_codex_v3';
const DAILY_DISPATCH_KEY = 'flagship_daily_dispatch_v3';
const COLOR_LABELS_PREF_KEY = 'flagship_color_labels_pref';
const FIRST_SESSION_KEY = 'flagship_sessions_count';

export function getDiscoveredFlagIds() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordDiscoveredFlags(flagIds = []) {
  if (typeof localStorage === 'undefined' || !Array.isArray(flagIds) || flagIds.length === 0) {
    return getDiscoveredFlagIds();
  }
  const set = new Set(getDiscoveredFlagIds());
  for (const id of flagIds) {
    if (typeof id === 'string' && id.length > 0) set.add(id);
  }
  const next = Array.from(set);
  try {
    localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function getSavedDailyDispatch(todayKey) {
  if (typeof localStorage === 'undefined' || !todayKey) return null;
  try {
    const raw = localStorage.getItem(DAILY_DISPATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.dateKey === todayKey) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveDailyDispatch(todayKey, dispatch) {
  if (typeof localStorage === 'undefined' || !todayKey) return;
  try {
    localStorage.setItem(
      DAILY_DISPATCH_KEY,
      JSON.stringify({ ...dispatch, dateKey: todayKey, savedAt: Date.now() })
    );
  } catch {}
}

export function getColorLabelsPref() {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(COLOR_LABELS_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setColorLabelsPref(enabled) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COLOR_LABELS_PREF_KEY, enabled ? '1' : '0');
  } catch {}
}

export function bumpAndCheckFirstSession() {
  if (typeof localStorage === 'undefined') return true;
  try {
    const prev = parseInt(localStorage.getItem(FIRST_SESSION_KEY) || '0', 10) || 0;
    localStorage.setItem(FIRST_SESSION_KEY, String(prev + 1));
    return prev === 0;
  } catch {
    return true;
  }
}
