// Spherical geodesic calculations, procedural 5-arc daily corridor engine,
// curated "Mercator Trap" overrides, and smooth continuous precision scoring.

import { CITIES, CITY_BY_ID } from './cities.js';

// Pure deterministic Mulberry32 PRNG & UTC date helper (zero DOM/localStorage deps for Node & Vite)
function createLocalPRNG(seed) {
  let s = Math.abs(seed) || 123456789;
  return function () {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTodayUtcKey() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

// Spherical forward azimuth (initial bearing) from (lat1, lon1) to (lat2, lon2)
export function calculateInitialBearing(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);

  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);

  const θ = Math.atan2(y, x);
  const bearing = (toDeg(θ) + 360) % 360;
  return Math.round(bearing) % 360;
}

// Great-circle distance in kilometers (Haversine)
export function calculateGreatCircleDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return Math.round(R * c);
}

// Constant course (Rhumb Line / straight line on Mercator projection)
export function calculateRhumbBearing(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  let Δλ = toRad(lon2 - lon1);
  const Δψ = Math.log(Math.tan(Math.PI / 4 + φ2 / 2) / Math.tan(Math.PI / 4 + φ1 / 2));
  if (Math.abs(Δλ) > Math.PI) {
    Δλ = Δλ > 0 ? -(2 * Math.PI - Δλ) : (2 * Math.PI + Δλ);
  }
  return Math.round((toDeg(Math.atan2(Δλ, Δψ)) + 360) % 360) % 360;
}

// Distance along constant rhumb line course in kilometers
export function calculateRhumbDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  let Δλ = toRad(lon2 - lon1);
  if (Math.abs(Δλ) > Math.PI) {
    Δλ = Δλ > 0 ? -(2 * Math.PI - Δλ) : (2 * Math.PI + Δλ);
  }
  const Δψ = Math.log(Math.tan(Math.PI / 4 + φ2 / 2) / Math.tan(Math.PI / 4 + φ1 / 2));
  const q = Math.abs(Δψ) > 1e-10 ? Δφ / Δψ : Math.cos(φ1);
  return Math.round(R * Math.sqrt(Δφ * Δφ + q * q * Δλ * Δλ));
}

// SLERP interpolation for Great Circle points
export function interpolateGreatCirclePoints(lat1, lon1, lat2, lon2, n = 64) {
  const toVec = (lat, lon) => {
    const φ = toRad(lat);
    const λ = toRad(lon);
    return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)];
  };
  const toLatLon = (v) => {
    const lat = toDeg(Math.asin(Math.max(-1, Math.min(1, v[2]))));
    const lon = toDeg(Math.atan2(v[1], v[0]));
    return { lat, lon };
  };

  const p1 = toVec(lat1, lon1);
  const p2 = toVec(lat2, lon2);
  let dot = p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2];
  dot = Math.max(-1, Math.min(1, dot));
  const omega = Math.acos(dot);
  const points = [];

  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (omega < 1e-6) {
      points.push([lon1, lat1]);
      continue;
    }
    const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s2 = Math.sin(t * omega) / Math.sin(omega);
    const vx = s1 * p1[0] + s2 * p2[0];
    const vy = s1 * p1[1] + s2 * p2[1];
    const vz = s1 * p1[2] + s2 * p2[2];
    const pt = toLatLon([vx, vy, vz]);
    points.push([pt.lon, pt.lat]);
  }
  return points;
}

// True Mercator constant-bearing (loxodrome) interpolation via isometric latitude
export function interpolateRhumbLinePoints(lat1, lon1, lat2, lon2, n = 64) {
  const points = [];
  let dLon = lon2 - lon1;
  if (Math.abs(dLon) > 180) {
    dLon = dLon > 0 ? dLon - 360 : dLon + 360;
  }

  const clampLat = (lat) => Math.max(-85, Math.min(85, lat));
  const psi1 = Math.log(Math.tan(Math.PI / 4 + toRad(clampLat(lat1)) / 2));
  const psi2 = Math.log(Math.tan(Math.PI / 4 + toRad(clampLat(lat2)) / 2));

  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const psi = psi1 + t * (psi2 - psi1);
    const lat = toDeg(2 * Math.atan(Math.exp(psi)) - Math.PI / 2);
    let lon = lon1 + t * dLon;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    points.push([lon, lat]);
  }
  return points;
}

// Shortest angular difference between two bearings in degrees [0, 180]
export function calculateBearingDelta(guess, target) {
  const g = ((guess % 360) + 360) % 360;
  const t = ((target % 360) + 360) % 360;
  let diff = Math.abs(g - t);
  if (diff > 180) diff = 360 - diff;
  return Math.round(diff * 10) / 10;
}

// 16-point compass rose conversion
export function getCompassHeading(deg) {
  const normalized = ((deg % 360) + 360) % 360;
  const points = [
    'N', 'NNE', 'NE', 'ENE',
    'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW',
    'W', 'WNW', 'NW', 'NNW',
  ];
  const index = Math.round(normalized / 22.5) % 16;
  return points[index];
}

export function formatDegrees(deg) {
  const normalized = Math.round(((deg % 360) + 360) % 360) % 360;
  return `${String(normalized).padStart(3, '0')}°`;
}

// Smooth, fair continuous precision scoring (0–1,000 per arc; 5,000 max in Daily)
export function calculateBearingScore(deltaDeg) {
  const d = Math.max(0, Math.min(180, Number(deltaDeg) || 0));
  const timeDelta = getAccuracyTimeDelta(d);

  if (d <= 1.5) {
    return {
      score: 1000,
      grade: 'TRUE MERIDIAN',
      badge: 'TRUE MERIDIAN',
      color: 'text-emerald-400',
      isBullseye: true,
      timeBonus: 5,
      timeDelta,
    };
  }
  if (d <= 5) {
    const score = Math.round(990 - ((d - 1.5) / 3.5) * 90);
    return {
      score,
      grade: 'PINPOINT',
      badge: 'PINPOINT',
      color: 'text-emerald-300',
      isBullseye: false,
      timeBonus: 4,
      timeDelta,
    };
  }
  if (d <= 12) {
    const score = Math.round(895 - ((d - 5) / 7) * 145);
    return {
      score,
      grade: 'HIGH PRECISION',
      badge: 'HIGH PRECISION',
      color: 'text-orange-400',
      isBullseye: false,
      timeBonus: 3,
      timeDelta,
    };
  }
  if (d <= 25) {
    const score = Math.round(745 - ((d - 12) / 13) * 245);
    return {
      score,
      grade: 'ON COURSE',
      badge: 'ON COURSE',
      color: 'text-amber-300',
      isBullseye: false,
      timeBonus: 2,
      timeDelta,
    };
  }
  if (d <= 45) {
    const score = Math.round(495 - ((d - 25) / 20) * 295);
    return {
      score,
      grade: 'DEVIATION',
      badge: 'DEVIATION',
      color: 'text-amber-400',
      isBullseye: false,
      timeBonus: 0,
      timeDelta,
    };
  }
  if (d <= 90) {
    const t = (d - 45) / 45;
    const score = Math.round(195 * Math.pow(1 - t, 1.35));
    return {
      score,
      grade: 'OFF COURSE',
      badge: 'OFF COURSE',
      color: 'text-rose-400',
      isBullseye: false,
      timeBonus: 0,
      timeDelta,
    };
  }
  return {
    score: 0,
    grade: 'WRONG HEMISPHERE',
    badge: 'WRONG HEMISPHERE',
    color: 'text-rose-500',
    isBullseye: false,
    timeBonus: 0,
    timeDelta,
  };
}

// Time Challenge time delta seconds based on accuracy (+5s down to -2s penalty)
export function getAccuracyTimeDelta(deltaDeg) {
  if (deltaDeg <= 1.5) return 5;
  if (deltaDeg <= 5) return 4;
  if (deltaDeg <= 12) return 3;
  if (deltaDeg <= 25) return 2;
  if (deltaDeg <= 45) return 0;
  return -2;
}

export function getAccuracyTimeBonus(deltaDeg) {
  return Math.max(0, getAccuracyTimeDelta(deltaDeg));
}

// Curated editorial overrides for iconic "aha!" routes & Mercator Traps
const CURATED_CORRIDORS = {
  'nyc-lon': {
    category: 'Transatlantic Corridor',
    whyTitle: "WHY THIS HEADS NORTHEAST (051°)",
    whyText: "Flat maps make London look east-northeast, but transatlantic flights arc sharply northeast over Newfoundland and Ireland to hug the shorter northern latitude.",
  },
  'lon-nyc': {
    category: 'Westbound Atlantic Arc',
    whyTitle: "WHY LONDON → NYC STARTS NORTHWEST",
    whyText: "Even though New York is 11° farther south than London, the shortest spherical arc launches west-northwest toward Greenland before curving south to JFK.",
  },
  'sfo-tok': {
    category: 'North Pacific Great Circle',
    whyTitle: "WHY TOKYO IS NORTHWEST FROM SFO",
    whyText: "On a flat map Tokyo looks due west, but Earth's curvature sends planes climbing northwest over Alaska and the Aleutians — saving over 1,000 km.",
  },
  'tok-sfo': {
    category: 'Eastbound Pacific Arc',
    whyTitle: "WHY TOKYO → SFO LAUNCHES NORTHEAST",
    whyText: "Despite San Francisco sitting at nearly the same latitude as Tokyo, the great-circle path heads sharply northeast past Kamchatka and the Bering Sea.",
  },
  'syd-scl': {
    category: 'Southern Ocean Corridor',
    whyTitle: "WHY THIS ISN'T DUE EAST",
    whyText: "Flat maps show Sydney and Santiago on the same horizontal line, but the shortest path plunges southeast toward Antarctica before curving north to Chile.",
  },
  'scl-syd': {
    category: 'Antarctic Rim Flight',
    whyTitle: "WHY SANTIAGO → SYDNEY HEADS SOUTHWEST",
    whyText: "Instead of heading west across the South Pacific, the spherical shortest path dips sharply southwest near the Antarctic ice shelf.",
  },
  'ber-tok': {
    category: 'Eurasian Polar Arc',
    whyTitle: "WHY BERLIN → TOKYO HEADS NORTHEAST",
    whyText: "Flat maps suggest flying east across Asia, but near northern latitudes meridians converge — so the shortest path climbs northeast over Scandinavia and Siberia.",
  },
  'lon-lax': {
    category: 'Polar Transatlantic',
    whyTitle: "WHY LONDON → LA LAUNCHES NORTHWEST",
    whyText: "Los Angeles is 17° south of London, yet flights depart sharply northwest over Iceland, Greenland, and northern Canada.",
  },
  'par-sfo': {
    category: 'Sub-Arctic Crossing',
    whyTitle: "WHY PARIS → SFO SKIMS GREENLAND",
    whyText: "Earth's sphere pulls this route far north of a flat-map straight line, departing northwest over Scotland and Greenland.",
  },
  'mia-lim': {
    category: 'South American Longitude Trap',
    whyTitle: "WHY LIMA IS ALMOST DUE SOUTH OF MIAMI",
    whyText: "Most people picture South America directly beneath North America — actually it sits far east! Lima lies slightly east of Miami's meridian.",
  },
  'nyc-lim': {
    category: 'Pan-American Meridian',
    whyTitle: "WHY LIMA IS DUE SOUTH OF NEW YORK",
    whyText: "Peru sits on almost the exact same longitude as New York City (~75°W), making this a near-straight drop down the meridian.",
  },
  'mia-rio': {
    category: 'Pan-American Corridor',
    whyTitle: "SOUTH AMERICA LIES FAR EAST",
    whyText: "Rio de Janeiro is nearly 37° of longitude east of Miami — almost halfway across the Atlantic — giving a steep southeast heading.",
  },
  'bue-cpt': {
    category: 'South Atlantic Arc',
    whyTitle: "WHY THE SOUTH ATLANTIC CURVES SOUTH",
    whyText: "Buenos Aires and Cape Town sit at matching southern latitudes (~34°S), so the shortest spherical route bends southeast toward the Roaring Forties.",
  },
  'jnb-syd': {
    category: 'Southern Indian Ocean',
    whyTitle: "DIPPING TOWARD ANTARCTICA",
    whyText: "At southern latitudes, great-circle paths arch south toward the pole — departing Johannesburg southeast rather than due east.",
  },
  'dxb-sfo': {
    category: 'Ultra-Long-Haul Polar',
    whyTitle: "OVER THE NORTH POLE FROM DUBAI",
    whyText: "Dubai and San Francisco are nearly opposite in longitude across the northern hemisphere, so the shortest route launches almost straight north over the Arctic!",
  },
  'sin-nyc': {
    category: "World's Longest Flight",
    whyTitle: "WHY SINGAPORE → NYC HEADS DUE NORTH",
    whyText: "Because Singapore and New York are ~178° apart in longitude, flying almost straight north over the Arctic is far shorter than going east or west.",
  },
  'chi-del': {
    category: 'Cross-Polar Corridor',
    whyTitle: "WHY CHICAGO → DELHI LAUNCHES NORTH-NORTHEAST",
    whyText: "New Delhi sits nearly opposite Chicago around the northern globe, pulling the shortest arc straight over the Arctic Circle instead of across the Atlantic.",
  },
  'rey-tok': {
    category: 'High-Arctic Transit',
    whyTitle: "STRAIGHT OVER THE ARCTIC OCEAN",
    whyText: "From Iceland at 64°N, the fastest way to Japan isn't east across Eurasia — it launches nearly north-northeast across the top of the planet!",
  },
  'mad-nyc': {
    category: 'Iberian Atlantic Arc',
    whyTitle: "WHY MADRID → NYC STARTS NORTHWEST",
    whyText: "Madrid and New York share virtually the same latitude (~40°N), yet spherical geometry curves the shortest path northwest over Nova Scotia.",
  },
  'cai-cpt': {
    category: 'Trans-African Spine',
    whyTitle: "THE GREAT RIFT MERIDIAN",
    whyText: "Cairo to Cape Town runs almost down a single north-south line across Africa, so the flat map and 3D globe closely agree.",
  },
  'pun-mcm': {
    category: 'Antarctic Gate',
    whyTitle: "APPROACHING THE SOUTH POLE",
    whyText: "Crossing the Drake Passage toward Antarctica's McMurdo Station bends tightly around the southern polar cap.",
  },
};

// Infer an evocative corridor category when no curated override exists
function inferCategory(origin, dest, distKm, trapDelta) {
  if (trapDelta >= 25) return 'Mercator Trap Arc';
  if (origin.region === 'Polar' || dest.region === 'Polar') return 'Polar Expedition';
  if (origin.region === dest.region) return `${origin.region} Corridor`;
  if (distKm >= 10000) return 'Ultra-Long-Haul Arc';
  if (
    (origin.region === 'North America' && dest.region === 'Europe') ||
    (origin.region === 'Europe' && dest.region === 'North America')
  ) {
    return 'Transatlantic Corridor';
  }
  if (
    (origin.region === 'North America' && (dest.region === 'Asia' || dest.region === 'Oceania')) ||
    ((origin.region === 'Asia' || origin.region === 'Oceania') && dest.region === 'North America')
  ) {
    return 'Transpacific Arc';
  }
  if (origin.lat * dest.lat < 0) return 'Cross-Hemisphere Leg';
  return 'Intercontinental Route';
}

// Dynamic Algorithmic "WHY" Explanation Generator with Curated Overrides
export function generateWhyExplanation(origin, dest, gcBearing, rhumbBearing, gcDist, rhumbDist, routeId) {
  const override = CURATED_CORRIDORS[routeId];
  if (override) {
    return {
      title: override.whyTitle,
      text: override.whyText,
      category: override.category,
    };
  }

  let delta = Math.abs(gcBearing - rhumbBearing);
  if (delta > 180) delta = 360 - delta;
  delta = Math.round(delta);

  const extraKm = Math.max(0, rhumbDist - gcDist);
  const midLat = (origin.lat + dest.lat) / 2;
  const poleDir = midLat >= 0 ? 'north toward the Arctic' : 'south toward Antarctica';
  const category = inferCategory(origin, dest, gcDist, delta);

  if (delta < 12) {
    return {
      category,
      title: 'TRUE SPHERICAL ALIGNMENT',
      text: `Great-circle and flat-map bearings closely match here (Δ${delta}°). Departing ${origin.name} on ${formatDegrees(gcBearing)} (${getCompassHeading(gcBearing)}) points straight toward ${dest.name}.`,
    };
  }

  if (delta >= 22) {
    return {
      category,
      title: `MERCATOR TRAP: Δ${delta}° CURVE`,
      text: `A flat map points ${formatDegrees(rhumbBearing)} (${getCompassHeading(rhumbBearing)}), but Earth's sphere bends the shortest path ${poleDir} to ${formatDegrees(gcBearing)} (${getCompassHeading(gcBearing)})${extraKm >= 100 ? `, saving ${extraKm.toLocaleString()} km` : ''}!`,
    };
  }

  return {
    category,
    title: `SPHERICAL CURVE: Δ${delta}° OFFSET`,
    text: `Flat maps suggest ${formatDegrees(rhumbBearing)} (${getCompassHeading(rhumbBearing)}), while the shortest spherical arc bends ${poleDir} to ${formatDegrees(gcBearing)} (${getCompassHeading(gcBearing)})${extraKm >= 50 ? `, saving ${extraKm.toLocaleString()} km` : ''}.`,
  };
}

// Build a fully enriched corridor object from any two city objects
export function buildCorridor(origin, dest, options = {}) {
  const id = `${origin.id}-${dest.id}`;
  const trueBearing = calculateInitialBearing(origin.lat, origin.lon, dest.lat, dest.lon);
  const distanceKm = calculateGreatCircleDistance(origin.lat, origin.lon, dest.lat, dest.lon);
  const rhumbBearing = calculateRhumbBearing(origin.lat, origin.lon, dest.lat, dest.lon);
  const rhumbDistanceKm = calculateRhumbDistance(origin.lat, origin.lon, dest.lat, dest.lon);
  const heading = getCompassHeading(trueBearing);
  const rhumbHeading = getCompassHeading(rhumbBearing);

  let trapDelta = Math.abs(trueBearing - rhumbBearing);
  if (trapDelta > 180) trapDelta = 360 - trapDelta;
  trapDelta = Math.round(trapDelta * 10) / 10;

  const why = generateWhyExplanation(
    origin,
    dest,
    trueBearing,
    rhumbBearing,
    distanceKm,
    rhumbDistanceKm,
    id
  );

  return {
    id,
    category: options.category || why.category,
    difficulty: options.difficulty || (trapDelta >= 22 ? 'Hard' : distanceKm >= 6000 ? 'Tricky' : 'Normal'),
    isBossArc: Boolean(options.isBossArc),
    origin,
    dest,
    trueBearing,
    distanceKm,
    heading,
    rhumbBearing,
    rhumbDistanceKm,
    rhumbHeading,
    mercatorTrapDelta: trapDelta,
    isMercatorTrap: trapDelta >= 15,
    whyTitle: why.title,
    whyText: why.text,
  };
}

// Legacy curated 24 routes kept exported for backward compatibility
const LEGACY_PAIRS = [
  ['nyc', 'lon'], ['lon', 'par'], ['par', 'rom'], ['mad', 'lis'], ['rey', 'osl'],
  ['tok', 'syd'], ['lax', 'hnl'], ['sfo', 'tok'], ['sin', 'syd'], ['hkg', 'dxb'],
  ['mia', 'rio'], ['pan', 'gal'], ['bue', 'cpt'], ['anc', 'hnl'], ['tor', 'hav'],
  ['cai', 'cpt'], ['dxb', 'sin'], ['gib', 'cai'], ['bom', 'nbo'], ['tos', 'lyr'],
  ['puq', 'mcm'], ['ber', 'tok'], ['syd', 'scl'], ['jnb', 'per'],
];

export const WAYPOINTS = LEGACY_PAIRS
  .map(([a, b]) => [CITY_BY_ID[a], CITY_BY_ID[b]])
  .filter(([a, b]) => a && b)
  .map(([a, b]) => buildCorridor(a, b));

export const ENRICHED_WAYPOINTS = WAYPOINTS;

export const ROUNDS_PER_DAILY = 5;
export const DAILY_MAX_SCORE = ROUNDS_PER_DAILY * 1000;

// Deterministic Daily Puzzle Number (#1 = 2026-11-27 launch date)
const LAUNCH_EPOCH_UTC = Date.UTC(2026, 10, 27); // Nov 27, 2026
export function getBearingsPuzzleNumber(dateKey = null) {
  const key = typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : getTodayUtcKey();
  const [y, m, d] = key.split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((targetUtc - LAUNCH_EPOCH_UTC) / 86400000);
  return Math.max(1, diffDays + 1);
}

// Pick one corridor matching a predicate using deterministic PRNG without reusing cities
function pickConstrainedCorridor(prng, usedCityIds, predicate, maxAttempts = 600) {
  const n = CITIES.length;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const oIdx = Math.floor(prng() * n);
    const dIdx = Math.floor(prng() * n);
    if (oIdx === dIdx) continue;

    const origin = CITIES[oIdx];
    const dest = CITIES[dIdx];
    if (usedCityIds.has(origin.id) || usedCityIds.has(dest.id)) continue;

    const dist = calculateGreatCircleDistance(origin.lat, origin.lon, dest.lat, dest.lon);
    if (dist < 500 || dist > 18200) continue; // Avoid ultra-short hops & antipodal ambiguity

    const trueBearing = calculateInitialBearing(origin.lat, origin.lon, dest.lat, dest.lon);
    const rhumbBearing = calculateRhumbBearing(origin.lat, origin.lon, dest.lat, dest.lon);
    let trapDelta = Math.abs(trueBearing - rhumbBearing);
    if (trapDelta > 180) trapDelta = 360 - trapDelta;

    if (predicate({ origin, dest, dist, trapDelta })) {
      usedCityIds.add(origin.id);
      usedCityIds.add(dest.id);
      return { origin, dest };
    }
  }
  return null;
}

// Deterministic paced 5-arc daily selector across 125+ cities (15,000+ corridors)
// Arc 1: Warmup | Arc 2: Continental | Arc 3: Cross-Oceanic | Arc 4: Long-Haul | Arc 5: MERCATOR BOSS
export function getDailyWaypoints(seed) {
  const numericSeed = Number.isFinite(Number(seed)) && Number(seed) !== 0 ? Math.abs(Math.floor(Number(seed))) : 20261127;
  // Salt the seed specifically for Bearings v2 procedural generator
  const prng = createLocalPRNG(numericSeed ^ 0x5be0cd19);
  const usedCityIds = new Set();

  const slots = [
    {
      label: 'Easy',
      isBossArc: false,
      predicate: ({ origin, dest, dist, trapDelta }) =>
        origin.tier === 1 && dest.tier === 1 && dist >= 700 && dist <= 3400 && trapDelta < 12,
      fallback: ({ dist }) => dist >= 600 && dist <= 4500,
    },
    {
      label: 'Normal',
      isBossArc: false,
      predicate: ({ origin, dest, dist, trapDelta }) =>
        (origin.tier === 1 || dest.tier === 1) && dist >= 2400 && dist <= 6200 && trapDelta < 18,
      fallback: ({ dist }) => dist >= 2000 && dist <= 7000,
    },
    {
      label: 'Normal',
      isBossArc: false,
      predicate: ({ origin, dest, dist }) =>
        origin.region !== dest.region && dist >= 4500 && dist <= 9800,
      fallback: ({ dist }) => dist >= 4000 && dist <= 11000,
    },
    {
      label: 'Tricky',
      isBossArc: false,
      predicate: ({ origin, dest, dist, trapDelta }) =>
        origin.region !== dest.region &&
        dist >= 6500 &&
        dist <= 15000 &&
        (origin.lat * dest.lat < 0 || trapDelta >= 14),
      fallback: ({ dist }) => dist >= 5500 && dist <= 16000,
    },
    {
      label: 'Boss',
      isBossArc: true,
      predicate: ({ origin, dest, dist, trapDelta }) =>
        (origin.tier === 1 || dest.tier === 1) && dist >= 5200 && dist <= 16500 && trapDelta >= 24,
      fallback: ({ dist, trapDelta }) => dist >= 4500 && trapDelta >= 22,
    },
  ];

  const deck = [];
  for (const slot of slots) {
    let pair =
      pickConstrainedCorridor(prng, usedCityIds, slot.predicate, 900) ||
      pickConstrainedCorridor(prng, usedCityIds, slot.fallback, 600) ||
      pickConstrainedCorridor(prng, usedCityIds, () => true, 300);

    if (!pair) {
      // Absolute failsafe (should never happen with 125 cities)
      const fallbackWp = WAYPOINTS[deck.length % WAYPOINTS.length];
      pair = { origin: fallbackWp.origin, dest: fallbackWp.dest };
    }

    deck.push(
      buildCorridor(pair.origin, pair.dest, {
        difficulty: slot.label,
        isBossArc: slot.isBossArc,
        category: slot.isBossArc ? 'MERCATOR BOSS ARC' : undefined,
      })
    );
  }

  return deck;
}

// Dynamic random corridor for Time Challenge / Blitz (excludes recent route & cities)
export function getRandomWaypoint(excludeId = null, recentCityIds = []) {
  const recentSet = new Set(recentCityIds);
  const preferBoss = Math.random() < 0.28;

  for (let attempt = 0; attempt < 250; attempt++) {
    const oIdx = Math.floor(Math.random() * CITIES.length);
    const dIdx = Math.floor(Math.random() * CITIES.length);
    if (oIdx === dIdx) continue;

    const origin = CITIES[oIdx];
    const dest = CITIES[dIdx];
    const id = `${origin.id}-${dest.id}`;
    if (id === excludeId) continue;
    if (recentSet.has(origin.id) || recentSet.has(dest.id)) continue;

    // Keep Blitz snappy & recognizable: at least one Tier-1 city
    if (origin.tier > 1 && dest.tier > 1) continue;

    const dist = calculateGreatCircleDistance(origin.lat, origin.lon, dest.lat, dest.lon);
    if (dist < 650 || dist > 17500) continue;

    const corridor = buildCorridor(origin, dest);
    if (preferBoss && corridor.mercatorTrapDelta < 20 && attempt < 120) continue;
    return corridor;
  }

  // Fallback
  const candidates = excludeId ? WAYPOINTS.filter((w) => w.id !== excludeId) : WAYPOINTS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
