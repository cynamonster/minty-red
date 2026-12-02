// Automated verification suite for BEARINGS° procedural engine, geodesic math, scoring, and daily seeds.
import assert from 'node:assert/strict';
import { CITIES, CITY_BY_ID } from '../src/games/bearings/datasets/cities.js';
import {
  ROUNDS_PER_DAILY,
  DAILY_MAX_SCORE,
  calculateInitialBearing,
  calculateGreatCircleDistance,
  calculateRhumbBearing,
  calculateBearingDelta,
  calculateBearingScore,
  formatDegrees,
  getCompassHeading,
  getDailyWaypoints,
  getRandomWaypoint,
  getBearingsPuzzleNumber,
} from '../src/games/bearings/datasets/waypoints.js';

// Mirrors playerStorage.getDailySeed so test runs cleanly in Node without DOM dependencies
function getDailySeed(key) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

console.log('Running BEARINGS° test suite...');

// 1. City catalog integrity
assert.ok(CITIES.length >= 120, `Expected >= 120 cities, found ${CITIES.length}`);
const idSet = new Set(CITIES.map((c) => c.id));
assert.equal(idSet.size, CITIES.length, 'Duplicate city IDs found in CITIES');
for (const c of CITIES) {
  assert.ok(c.lat >= -90 && c.lat <= 90, `Invalid lat for ${c.id}`);
  assert.ok(c.lon >= -180 && c.lon <= 180, `Invalid lon for ${c.id}`);
  assert.ok(c.name && c.code && c.flag && c.country && c.region, `Missing fields for ${c.id}`);
}
console.log(`✓ City catalog verified (${CITIES.length} unique cities, ${(CITIES.length * (CITIES.length - 1)).toLocaleString()} directional corridors)`);

// 2. Geodesic math sanity checks
const nyc = CITY_BY_ID.nyc;
const lon = CITY_BY_ID.lon;
const sfo = CITY_BY_ID.sfo;
const tok = CITY_BY_ID.tok;
const syd = CITY_BY_ID.syd;
const scl = CITY_BY_ID.scl;

const nycToLon = calculateInitialBearing(nyc.lat, nyc.lon, lon.lat, lon.lon);
assert.ok(nycToLon >= 48 && nycToLon <= 54, `NYC->London bearing should be ~51°, got ${nycToLon}°`);

const sfoToTok = calculateInitialBearing(sfo.lat, sfo.lon, tok.lat, tok.lon);
assert.ok(sfoToTok >= 298 && sfoToTok <= 306, `SFO->Tokyo bearing should be ~302° (NW!), got ${sfoToTok}°`);

const sydToScl = calculateInitialBearing(syd.lat, syd.lon, scl.lat, scl.lon);
assert.ok(sydToScl >= 135 && sydToScl <= 155, `Sydney->Santiago bearing should be SE (~145°), got ${sydToScl}°`);

const nycLonDist = calculateGreatCircleDistance(nyc.lat, nyc.lon, lon.lat, lon.lon);
assert.ok(nycLonDist >= 5500 && nycLonDist <= 5650, `NYC->London distance should be ~5570 km, got ${nycLonDist}`);

// Circular delta & degree wrap checks
assert.equal(calculateBearingDelta(359, 1), 2);
assert.equal(calculateBearingDelta(1, 359), 2);
assert.equal(calculateBearingDelta(0, 180), 180);
assert.equal(calculateBearingDelta(360, 0), 0);
assert.equal(formatDegrees(359.7), '000°');
assert.equal(formatDegrees(360), '000°');
assert.equal(getCompassHeading(359), 'N');
console.log('✓ Geodesic bearings, distances, wrap-around deltas, and formatting verified');

// 3. Smooth monotonic scoring curve (0..1000 per arc, 5000 daily max)
assert.equal(DAILY_MAX_SCORE, 5000);
assert.equal(calculateBearingScore(0).score, 1000);
assert.equal(calculateBearingScore(1.5).score, 1000);
assert.equal(calculateBearingScore(180).score, 0);
let prevScore = 1001;
for (let d = 0; d <= 180; d += 0.5) {
  const { score } = calculateBearingScore(d);
  assert.ok(score <= prevScore, `Score must be monotonically non-increasing: delta ${d}° scored ${score} > prev ${prevScore}`);
  assert.ok(score >= 0 && score <= 1000, `Score out of [0,1000] bounds at delta ${d}°`);
  prevScore = score;
}
// Verify smooth transition across old 45° cliff (45° vs 46° should not drop by 400 pts!)
const s45 = calculateBearingScore(45).score;
const s46 = calculateBearingScore(46).score;
assert.ok(s45 - s46 < 30, `Scoring cliff regression at 45°->46°: ${s45} -> ${s46}`);
console.log('✓ Continuous monotonic scoring curve verified (zero cliff at 45°)');

// 4. Deterministic Daily Generator across 365 consecutive days
const routePairsSeen = new Set();
let bossGuaranteePassed = 0;
for (let dayOffset = 0; dayOffset < 365; dayOffset++) {
  const d = new Date(Date.UTC(2026, 10, 27 + dayOffset));
  const key = d.toISOString().slice(0, 10);
  const seed = getDailySeed(key);
  const deckA = getDailyWaypoints(seed);
  const deckB = getDailyWaypoints(seed);

  assert.equal(deckA.length, ROUNDS_PER_DAILY, `Expected 5 arcs for ${key}`);
  assert.deepEqual(
    deckA.map((w) => w.id),
    deckB.map((w) => w.id),
    `Daily deck must be deterministic for ${key}`
  );

  // Every daily puzzle must use 10 completely distinct cities
  const dayCities = new Set();
  for (const w of deckA) {
    dayCities.add(w.origin.id);
    dayCities.add(w.dest.id);
    routePairsSeen.add(w.id);
  }
  assert.equal(dayCities.size, ROUNDS_PER_DAILY * 2, `Duplicate city within daily deck on ${key}`);

  // Arc 5 must be the Mercator Boss with trapDelta >= 22°
  const boss = deckA[4];
  assert.equal(boss.isBossArc, true, `Arc 5 must be flagged as Boss Arc on ${key}`);
  assert.ok(boss.mercatorTrapDelta >= 22, `Arc 5 boss trapDelta ${boss.mercatorTrapDelta}° < 22° on ${key}`);
  bossGuaranteePassed++;
}
assert.ok(routePairsSeen.size >= 1400, `Expected high route diversity across 365 days, got ${routePairsSeen.size} unique corridors`);
console.log(`✓ 365-day daily simulation passed (${bossGuaranteePassed}/365 Boss Arcs verified, ${routePairsSeen.size} unique corridors)`);

// 5. Puzzle numbering check
assert.equal(getBearingsPuzzleNumber('2026-11-27'), 1);
assert.equal(getBearingsPuzzleNumber('2026-12-01'), 5);
console.log('✓ Deterministic puzzle numbering verified (#1 = 2026-11-27, #5 = 2026-12-01)');

// 6. Blitz random waypoint anti-repeat check
const sampleBlitz = getRandomWaypoint('nyc-lon', ['nyc', 'lon', 'tok', 'sfo']);
assert.ok(sampleBlitz && sampleBlitz.origin && sampleBlitz.dest);
assert.notEqual(sampleBlitz.id, 'nyc-lon');
assert.ok(!['nyc', 'lon', 'tok', 'sfo'].includes(sampleBlitz.origin.id));
assert.ok(!['nyc', 'lon', 'tok', 'sfo'].includes(sampleBlitz.dest.id));
console.log('✓ Blitz anti-repeat corridor sampling verified');

console.log('\nALL BEARINGS° TESTS PASSED!');
