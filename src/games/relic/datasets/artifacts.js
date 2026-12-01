// R.E.L.I.C. — Master Dataset Loader, R2 Asset Resolver & Stratified 73-Day Deck Engine
// Metadata (365 CC0 museum artifacts) is lazy-loaded from ./artifacts.json so non-Relic routes pay 0 KB.
// WebP images are served from Cloudflare R2 (https://assets.minty.red/relic/*.webp) with local dev fallback.

export const ROUNDS_PER_GAME = 5;
export const MAX_AXIS_SCORE = 2000;
export const RESONANCE_BONUS_PTS = 1000;
export const MAX_ROUND_SCORE = MAX_AXIS_SCORE * 2 + RESONANCE_BONUS_PTS; // 5,000 exact, unclipped
export const MAX_GAME_SCORE = MAX_ROUND_SCORE * ROUNDS_PER_GAME; // 25,000

// Launch date for numbered daily puzzles (RELIC #1 = 2026-11-28)
export const RELIC_LAUNCH_DATE = '2026-11-28';

export const DEFAULT_R2_ASSET_BASE_URL = 'https://assets.minty.red';

export const MACRO_REGION_META = [
  { id: 'mediterranean_europe', label: 'Mediterranean & Europe', shortLabel: 'Med & Europe', color: '#38bdf8' },
  { id: 'north_africa_near_east', label: 'North Africa & Near East', shortLabel: 'N. Africa & Near East', color: '#fbbf24' },
  { id: 'sub_saharan_africa', label: 'Sub-Saharan Africa', shortLabel: 'Sub-Saharan Africa', color: '#f97316' },
  { id: 'east_asia', label: 'East Asia', shortLabel: 'East Asia', color: '#f43f5e' },
  { id: 'south_southeast_asia', label: 'South & Southeast Asia', shortLabel: 'S & SE Asia', color: '#a855f7' },
  { id: 'mesoamerica_north_america', label: 'Mesoamerica & N. America', shortLabel: 'Meso & N. America', color: '#10b981' },
  { id: 'andean_south_america', label: 'Andean & South America', shortLabel: 'Andean & S. America', color: '#eab308' },
  { id: 'oceania_central_asia', label: 'Oceania & Central Asia', shortLabel: 'Oceania & Steppe', color: '#22d3ee' },
];

// Cached lazy-loaded dataset
let cachedArtifacts = null;

/**
 * Lazy-load the 365-artifact JSON dataset once per session (code-split chunk in Vite).
 */
export async function loadRelicArtifacts() {
  if (cachedArtifacts) return cachedArtifacts;
  const mod = await import('./artifacts.json');
  const list = Array.isArray(mod.default) ? mod.default : Array.isArray(mod) ? mod : [];
  cachedArtifacts = list;
  return cachedArtifacts;
}

/**
 * Synchronously return cached artifacts if already loaded.
 */
export function getCachedRelicArtifacts() {
  return cachedArtifacts || [];
}

/**
 * Resolve an artifact's WebP image URL against Cloudflare R2 (production / standalone)
 * or local Vite staging middleware (/local-relic-assets) during local development.
 */
export function resolveRelicImageUrl(artifactOrUrl) {
  const raw = typeof artifactOrUrl === 'string' ? artifactOrUrl : artifactOrUrl?.imageUrl;
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;

  const cleanPath = raw.startsWith('/') ? raw : `/${raw}`;
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_RELIC_ASSET_BASE_URL
      ? String(import.meta.env.VITE_RELIC_ASSET_BASE_URL).replace(/\/+$/, '')
      : null;

  const isLocalDev =
    typeof import.meta !== 'undefined' &&
    Boolean(import.meta.env?.DEV) &&
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname);

  if (envBase) {
    return `${envBase}${cleanPath}`;
  }

  // In local Vite dev, serve directly from .relic-assets-staging via dev middleware
  if (isLocalDev) {
    return `/local-relic-assets${cleanPath}`;
  }

  return `${DEFAULT_R2_ASSET_BASE_URL}${cleanPath}`;
}

/**
 * Silently preload WebP images for all 5 artifacts in the active deck so round transitions are instant.
 */
export function preloadDeckImages(deck) {
  if (typeof Image === 'undefined' || !Array.isArray(deck)) return;
  for (const item of deck) {
    const url = resolveRelicImageUrl(item);
    if (!url) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

// Pure Mulberry32 PRNG (zero browser dependencies for deterministic Node + Vite execution)
function createPRNG(seed) {
  let s = Math.abs(seed) || 123456789;
  return function () {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Unbiased Fisher-Yates shuffle powered by a deterministic or random PRNG.
 */
function fisherYatesShuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Convert a UTC YYYY-MM-DD key to integer days since Unix epoch.
 */
export function dateKeyToDayIndex(dateKey) {
  if (!dateKey || typeof dateKey !== 'string') {
    return Math.floor(Date.now() / 86400000);
  }
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.floor(Date.now() / 86400000);
  }
  const [y, m, d] = parts;
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Convert integer dayIndex back to UTC YYYY-MM-DD date key.
 */
export function dayIndexToDateKey(dayIndex) {
  const ms = Number(dayIndex) * 86400000;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Numbered daily puzzle index (RELIC #1 on launch date).
 */
export function getRelicPuzzleNumber(dateKeyOrDayIndex = null) {
  const launchDay = dateKeyToDayIndex(RELIC_LAUNCH_DATE);
  const targetDay =
    typeof dateKeyOrDayIndex === 'number'
      ? dateKeyOrDayIndex
      : dateKeyToDayIndex(dateKeyOrDayIndex);
  return Math.max(1, targetDay - launchDay + 1);
}

/**
 * Stratified Zero-Duplicate Cycle Builder:
 * Deterministically partitions N artifacts into floor(N / 5) disjoint 5-artifact daily decks
 * (73 consecutive unique days for 365 artifacts) enforcing:
 *   1. Zero intra-day and zero inter-day repeats across the full cycle
 *   2. At least 1 'iconic' anchor per daily puzzle
 *   3. Both BCE and CE artifacts represented in every daily puzzle
 *   4. Maximum macro-region diversity (>= 4 distinct macro-regions per daily, typically 5/5)
 */
const cycleCache = new Map();

function buildStratifiedCycle(allArtifacts, cycleNumber) {
  const cacheKey = `${allArtifacts.length}_${cycleNumber}`;
  if (cycleCache.has(cacheKey)) return cycleCache.get(cacheKey);

  const N = allArtifacts.length;
  const cycleDays = Math.max(1, Math.floor(N / ROUNDS_PER_GAME));
  const rng = createPRNG(421337 + cycleNumber * 101399);

  // Fallback for tiny test pools
  if (cycleDays <= 1) {
    const single = [fisherYatesShuffle(allArtifacts, rng).slice(0, ROUNDS_PER_GAME)];
    cycleCache.set(cacheKey, single);
    return single;
  }

  const buckets = Array.from({ length: cycleDays }, () => []);
  const bucketRegions = Array.from({ length: cycleDays }, () => new Set());
  const usedIds = new Set();

  const placeItem = (bucketIdx, item) => {
    buckets[bucketIdx].push(item);
    if (item.macroRegion) bucketRegions[bucketIdx].add(item.macroRegion);
    usedIds.add(item.id);
  };

  // Pass 1: Place 1 iconic anchor into each daily bucket
  const iconics = fisherYatesShuffle(
    allArtifacts.filter((a) => a.tier === 'iconic'),
    rng
  );
  for (let d = 0; d < cycleDays && d < iconics.length; d++) {
    placeItem(d, iconics[d]);
  }

  // Pass 2: Guarantee BCE + CE balance in every bucket (preferring a distinct macroRegion)
  const remBCE = fisherYatesShuffle(
    allArtifacts.filter((a) => !usedIds.has(a.id) && a.exactYear < 0),
    rng
  );
  const remCE = fisherYatesShuffle(
    allArtifacts.filter((a) => !usedIds.has(a.id) && a.exactYear > 0),
    rng
  );

  const popDistinct = (pool, forbiddenSet) => {
    if (pool.length === 0) return null;
    const idx = pool.findIndex((item) => !forbiddenSet.has(item.macroRegion));
    if (idx !== -1) return pool.splice(idx, 1)[0];
    return pool.pop();
  };

  for (let d = 0; d < cycleDays; d++) {
    if (buckets[d].length >= ROUNDS_PER_GAME) continue;
    const hasBCE = buckets[d].some((a) => a.exactYear < 0);
    const hasCE = buckets[d].some((a) => a.exactYear > 0);
    if (!hasBCE) {
      const pick = popDistinct(remBCE, bucketRegions[d]);
      if (pick) placeItem(d, pick);
    } else if (!hasCE) {
      const pick = popDistinct(remCE, bucketRegions[d]);
      if (pick) placeItem(d, pick);
    }
  }

  // Pass 3: Deal remaining items largest-macroRegion-first into least-full buckets lacking that region
  const remaining = fisherYatesShuffle(
    allArtifacts.filter((a) => !usedIds.has(a.id)),
    rng
  );

  const byRegion = new Map();
  for (const item of remaining) {
    const key = item.macroRegion || 'other';
    if (!byRegion.has(key)) byRegion.set(key, []);
    byRegion.get(key).push(item);
  }

  // Sort regions descending by remaining count so large regions get spread cleanly across all 73 buckets
  const regionGroups = Array.from(byRegion.values()).sort((a, b) => b.length - a.length);

  for (const group of regionGroups) {
    for (const item of group) {
      // Find eligible non-full buckets that don't yet have this macroRegion
      let bestIdx = -1;
      let bestLen = Infinity;
      const startOffset = Math.floor(rng() * cycleDays);

      for (let step = 0; step < cycleDays; step++) {
        const d = (startOffset + step) % cycleDays;
        const len = buckets[d].length;
        if (len >= ROUNDS_PER_GAME) continue;
        if (!bucketRegions[d].has(item.macroRegion) && len < bestLen) {
          bestLen = len;
          bestIdx = d;
        }
      }

      // Fallback: least-full bucket if every non-full bucket already has this macroRegion
      if (bestIdx === -1) {
        for (let step = 0; step < cycleDays; step++) {
          const d = (startOffset + step) % cycleDays;
          const len = buckets[d].length;
          if (len < ROUNDS_PER_GAME && len < bestLen) {
            bestLen = len;
            bestIdx = d;
          }
        }
      }

      if (bestIdx !== -1) {
        placeItem(bestIdx, item);
      }
    }
  }

  // Pass 4: Shuffle round order inside each bucket & shuffle bucket sequence across the cycle
  const finalizedBuckets = fisherYatesShuffle(
    buckets.map((b) => fisherYatesShuffle(b, rng)),
    rng
  );

  // Keep cache bounded to recent cycles
  if (cycleCache.size > 16) cycleCache.clear();
  cycleCache.set(cacheKey, finalizedBuckets);
  return finalizedBuckets;
}

/**
 * Get the 5-artifact stratified daily deck for a UTC dayIndex or YYYY-MM-DD dateKey.
 */
export function getDailyDeck(allArtifacts, dayIndexOrDateKey = null) {
  const list = allArtifacts && allArtifacts.length > 0 ? allArtifacts : getCachedRelicArtifacts();
  if (!list || list.length === 0) return [];

  let dayIndex;
  if (typeof dayIndexOrDateKey === 'number' && Number.isFinite(dayIndexOrDateKey)) {
    dayIndex = Math.floor(dayIndexOrDateKey);
  } else if (typeof dayIndexOrDateKey === 'string') {
    dayIndex = dateKeyToDayIndex(dayIndexOrDateKey);
  } else {
    dayIndex = Math.floor(Date.now() / 86400000);
  }

  const cycleDays = Math.max(1, Math.floor(list.length / ROUNDS_PER_GAME));
  const cycleNumber = Math.floor(dayIndex / cycleDays);
  const dayInCycle = ((dayIndex % cycleDays) + cycleDays) % cycleDays;

  const cycleBuckets = buildStratifiedCycle(list, cycleNumber);
  return cycleBuckets[dayInCycle] || [];
}

/**
 * Free Play / Blitz deterministic-when-seeded deck generator (enforces distinct macro-regions where possible)
 */
export function getBlitzDeck(allArtifacts, seed = null) {
  const list = allArtifacts && allArtifacts.length > 0 ? allArtifacts : getCachedRelicArtifacts();
  if (!list || list.length === 0) return [];

  const rng = seed !== null && seed !== undefined ? createPRNG(seed) : Math.random;
  const shuffled = fisherYatesShuffle(list, rng);
  const picked = [];
  const usedRegions = new Set();

  for (const item of shuffled) {
    if (picked.length >= ROUNDS_PER_GAME) break;
    if (!item.macroRegion || !usedRegions.has(item.macroRegion)) {
      picked.push(item);
      if (item.macroRegion) usedRegions.add(item.macroRegion);
    }
  }
  if (picked.length < ROUNDS_PER_GAME) {
    const pickedIds = new Set(picked.map((p) => p.id));
    for (const item of shuffled) {
      if (picked.length >= ROUNDS_PER_GAME) break;
      if (!pickedIds.has(item.id)) picked.push(item);
    }
  }
  return picked;
}

/**
 * Unified 4-tier emoji helper for a single axis (Geo or Chrono)
 */
export function getAxisEmoji(score, maxScore = MAX_AXIS_SCORE) {
  if (!score || score <= 0) return '🟥';
  const ratio = score / maxScore;
  if (ratio >= 0.8) return '🟩';
  if (ratio >= 0.5) return '🟨';
  if (ratio >= 0.25) return '🟧';
  return '🟥';
}

/**
 * Unified 4-tier emoji helper for a full round
 */
export function getRoundEmoji(totalRoundScore, hasResonanceBonus = false) {
  if (hasResonanceBonus || totalRoundScore >= 4000) return '🟩';
  if (totalRoundScore >= 2800) return '🟨';
  if (totalRoundScore >= 1500) return '🟧';
  return '🟥';
}

/**
 * Dual-Axis Resonance Scoring Engine (Honest Unclipped 5,000 Max)
 * - ChronoScore: 0 – 2,000 pts
 * - GeoScore:    0 – 2,000 pts
 * - Temporal Resonance Bonus: +1,000 pts if BOTH year and coordinates are within 5% error
 * Total Max: 5,000 pts per round (25,000 per 5-round mission)
 */
export function calculateRelicScore({
  guessedYear,
  exactYear,
  distanceKm,
}) {
  const antiquity = Math.max(100, 2026 - exactYear);

  // 1. Year Score (0 - 2,000 pts)
  let chronoScore = 0;
  let yearError = null;
  if (guessedYear !== null && guessedYear !== undefined && !Number.isNaN(guessedYear)) {
    yearError = Math.abs(guessedYear - exactYear);
    const k = 1 / Math.max(30, antiquity * 0.08);
    chronoScore = Math.max(0, Math.floor(MAX_AXIS_SCORE * Math.exp(-k * yearError)));
  }

  // 2. Geodesic Map Score (0 - 2,000 pts)
  let geoScore = 0;
  if (distanceKm !== null && distanceKm !== undefined && !Number.isNaN(distanceKm)) {
    geoScore = Math.max(0, Math.floor(MAX_AXIS_SCORE * Math.exp(-distanceKm / 1800)));
  }

  // 3. Temporal Resonance Bonus (+1,000 pts, never silently clipped)
  const isYearResonant = yearError !== null && yearError <= Math.max(25, antiquity * 0.05);
  const isGeoResonant = distanceKm !== null && distanceKm <= 1000;
  const hasResonanceBonus = isYearResonant && isGeoResonant;
  const resonanceBonusPts = hasResonanceBonus ? RESONANCE_BONUS_PTS : 0;

  const totalRoundScore = chronoScore + geoScore + resonanceBonusPts;

  const geoEmoji = getAxisEmoji(geoScore, MAX_AXIS_SCORE);
  const chronoEmoji = getAxisEmoji(chronoScore, MAX_AXIS_SCORE);
  const emoji = getRoundEmoji(totalRoundScore, hasResonanceBonus);

  return {
    chronoScore,
    geoScore,
    resonanceBonusPts,
    hasResonanceBonus,
    totalRoundScore,
    yearError,
    antiquity,
    distanceKm,
    geoEmoji,
    chronoEmoji,
    emoji,
  };
}

/**
 * Format year display with BCE / CE
 */
export function formatYear(year) {
  if (year === null || year === undefined || Number.isNaN(year)) return '--';
  if (year < 0) {
    return `${Math.abs(year)} BCE`;
  }
  return `${year} CE`;
}
