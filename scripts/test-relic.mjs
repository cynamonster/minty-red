// Automated unit test suite for R.E.L.I.C. Sprint 2 (365 CC0 artifacts + 73-day stratified deck + R2 WebPs)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROUNDS_PER_GAME,
  MAX_AXIS_SCORE,
  RESONANCE_BONUS_PTS,
  MAX_ROUND_SCORE,
  getDailyDeck,
  getBlitzDeck,
  calculateRelicScore,
  dateKeyToDayIndex,
  dayIndexToDateKey,
  getRelicPuzzleNumber,
  formatYear,
  resolveRelicImageUrl,
} from '../src/games/relic/datasets/artifacts.js';
import {
  encodeChallenge,
  decodeChallenge,
} from '../src/shared/challenge/challengeCodec.js';
import {
  MACRO_REGIONS,
  findSpoilerToken,
} from './relic-gazetteer.mjs';

const ARTIFACTS_JSON_PATH = path.resolve('src/games/relic/datasets/artifacts.json');
const STAGING_WEBP_DIR = path.resolve('.relic-assets-staging/relic');
const ARTIFACTS = JSON.parse(fs.readFileSync(ARTIFACTS_JSON_PATH, 'utf8'));

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('Master dataset contains exactly 365 unique, spoiler-clean artifacts across all 8 macro-regions', () => {
  assert.equal(ARTIFACTS.length, 365);
  const seenIds = new Set();
  const regionCounts = Object.fromEntries(MACRO_REGIONS.map((r) => [r, 0]));
  let iconicCount = 0;
  let bceCount = 0;
  let ceCount = 0;

  for (const a of ARTIFACTS) {
    assert.ok(a.id && !seenIds.has(a.id), `Duplicate or missing id: ${a.id}`);
    seenIds.add(a.id);

    assert.ok(a.name && a.name.length >= 2, `Missing name for ${a.id}`);
    assert.ok(a.objectType && a.objectType.length >= 4, `Missing objectType for ${a.id}`);
    assert.ok(a.labMaterial && a.labMaterial.length >= 6, `Missing labMaterial for ${a.id}`);
    assert.ok(a.dimensions && a.dimensions.length >= 4, `Missing dimensions for ${a.id}`);
    assert.ok(MACRO_REGIONS.includes(a.macroRegion), `Invalid macroRegion ${a.macroRegion} for ${a.id}`);
    assert.ok(['iconic', 'regional', 'deep_cut'].includes(a.tier), `Invalid tier ${a.tier} for ${a.id}`);
    assert.ok(a.exactYear >= -3000 && a.exactYear <= 1900 && a.exactYear !== 0, `Invalid year ${a.exactYear} for ${a.id}`);
    assert.ok(a.coordinates.lat >= -90 && a.coordinates.lat <= 90, `Invalid lat for ${a.id}`);
    assert.ok(a.coordinates.lng >= -180 && a.coordinates.lng <= 180, `Invalid lng for ${a.id}`);
    assert.ok(a.imageUrl === `/relic/${a.id}.webp`, `Unexpected imageUrl ${a.imageUrl} for ${a.id}`);

    const spoiler = findSpoilerToken(a);
    assert.equal(
      spoiler,
      null,
      `Spoiler token "${spoiler}" found in pre-reveal fields for ${a.id}: type="${a.objectType}", mat="${a.labMaterial}", dim="${a.dimensions}"`
    );

    regionCounts[a.macroRegion] += 1;
    if (a.tier === 'iconic') iconicCount += 1;
    if (a.exactYear < 0) bceCount += 1;
    else ceCount += 1;
  }

  for (const r of MACRO_REGIONS) {
    assert.ok(regionCounts[r] >= 20, `Macro-region ${r} underrepresented: ${regionCounts[r]}`);
  }
  assert.ok(iconicCount >= 73, `Expected at least 73 iconic anchors, got ${iconicCount}`);
  assert.ok(bceCount >= 100 && ceCount >= 150, `Expected healthy BCE/CE mix, got ${bceCount} BCE / ${ceCount} CE`);
});

test('All 365 staged WebP files (when staging exists) have valid RIFF/WEBP headers and meet size caps', () => {
  if (!fs.existsSync(STAGING_WEBP_DIR)) {
    console.log('  (skipped local staging check — .relic-assets-staging not present in CI)');
    return;
  }
  let totalBytes = 0;
  for (const a of ARTIFACTS) {
    const filePath = path.join(STAGING_WEBP_DIR, `${a.id}.webp`);
    assert.ok(fs.existsSync(filePath), `Missing WebP file: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size >= 2500 && stat.size <= 160 * 1024, `WebP out of size bounds (${stat.size}B): ${a.id}`);
    const header = Buffer.alloc(12);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);
    assert.equal(header.toString('ascii', 0, 4), 'RIFF', `Invalid RIFF header for ${a.id}`);
    assert.equal(header.toString('ascii', 8, 12), 'WEBP', `Invalid WEBP header for ${a.id}`);
    totalBytes += stat.size;
  }
  const avgKb = totalBytes / ARTIFACTS.length / 1024;
  assert.ok(avgKb <= 70, `Average WebP size too high: ${avgKb.toFixed(1)} KB`);
});

test('Stratified getDailyDeck guarantees 0 repeats, >=4 macro-regions, >=1 iconic, and BCE+CE across all 73 consecutive days', () => {
  const cycleDays = Math.floor(ARTIFACTS.length / ROUNDS_PER_GAME);
  assert.equal(cycleDays, 73);
  const baseDay = dateKeyToDayIndex('2026-12-01');
  const cycleStart = baseDay - (baseDay % cycleDays);
  const seenAcrossCycle = new Set();

  for (let offset = 0; offset < cycleDays; offset++) {
    const deck = getDailyDeck(ARTIFACTS, cycleStart + offset);
    assert.equal(deck.length, ROUNDS_PER_GAME, `Wrong deck length on day offset ${offset}`);

    const dayIds = new Set(deck.map((r) => r.id));
    assert.equal(dayIds.size, ROUNDS_PER_GAME, `Intra-day duplicate on day offset ${offset}`);
    for (const id of dayIds) {
      assert.ok(!seenAcrossCycle.has(id), `Inter-day repeat found in 73-day cycle: ${id}`);
      seenAcrossCycle.add(id);
    }

    const distinctRegions = new Set(deck.map((r) => r.macroRegion));
    assert.ok(
      distinctRegions.size >= 4,
      `Day offset ${offset} has only ${distinctRegions.size} distinct macro-regions`
    );

    const hasIconic = deck.some((r) => r.tier === 'iconic');
    assert.ok(hasIconic, `Day offset ${offset} missing iconic anchor`);

    const hasBCE = deck.some((r) => r.exactYear < 0);
    const hasCE = deck.some((r) => r.exactYear > 0);
    assert.ok(hasBCE && hasCE, `Day offset ${offset} missing BCE/CE mix (BCE=${hasBCE}, CE=${hasCE})`);
  }

  assert.equal(seenAcrossCycle.size, ARTIFACTS.length);
});

test('dateKeyToDayIndex / dayIndexToDateKey / getRelicPuzzleNumber / resolveRelicImageUrl work deterministically', () => {
  const key = '2026-12-01';
  const idx = dateKeyToDayIndex(key);
  assert.equal(dayIndexToDateKey(idx), key);
  assert.equal(getRelicPuzzleNumber('2026-11-28'), 1);
  assert.equal(getRelicPuzzleNumber('2026-12-01'), 4);

  const deckA = getDailyDeck(ARTIFACTS, key).map((r) => r.id);
  const deckB = getDailyDeck(ARTIFACTS, idx).map((r) => r.id);
  assert.deepEqual(deckA, deckB);

  assert.equal(
    resolveRelicImageUrl(ARTIFACTS[0]),
    `https://assets.minty.red/relic/${ARTIFACTS[0].id}.webp`
  );
});

test('Challenge encode/decode guarantees exact 5-artifact parity for both Daily and Blitz on 365-artifact pool', () => {
  const dayIdx = dateKeyToDayIndex('2026-12-01');
  const challengerDailyDeck = getDailyDeck(ARTIFACTS, dayIdx).map((r) => r.id);
  const dailyCode = encodeChallenge('relic', dayIdx, 21400, 92.4, 'daily');
  const decodedDaily = decodeChallenge(dailyCode);
  assert.equal(decodedDaily.gameSlug, 'relic');
  assert.equal(decodedDaily.mode, 'daily');
  const friendDailyDeck = getDailyDeck(ARTIFACTS, decodedDaily.seed).map((r) => r.id);
  assert.deepEqual(friendDailyDeck, challengerDailyDeck);

  const blitzSeed = 482917364;
  const challengerBlitzDeck = getBlitzDeck(ARTIFACTS, blitzSeed).map((r) => r.id);
  const blitzCode = encodeChallenge('relic', blitzSeed, 18250, 61.2, 'blitz');
  const decodedBlitz = decodeChallenge(blitzCode);
  assert.equal(decodedBlitz.gameSlug, 'relic');
  assert.equal(decodedBlitz.mode, 'blitz');
  const friendBlitzDeck = getBlitzDeck(ARTIFACTS, decodedBlitz.seed).map((r) => r.id);
  assert.deepEqual(friendBlitzDeck, challengerBlitzDeck);
});

test('calculateRelicScore awards unclipped 5,000 max with Resonance Bonus and handles BCE/CE & partial timeouts', () => {
  const perfect = calculateRelicScore({ guessedYear: -1323, exactYear: -1323, distanceKm: 0 });
  assert.equal(perfect.chronoScore, MAX_AXIS_SCORE);
  assert.equal(perfect.geoScore, MAX_AXIS_SCORE);
  assert.equal(perfect.hasResonanceBonus, true);
  assert.equal(perfect.resonanceBonusPts, RESONANCE_BONUS_PTS);
  assert.equal(perfect.totalRoundScore, MAX_ROUND_SCORE);
  assert.equal(perfect.geoEmoji, '🟩');
  assert.equal(perfect.chronoEmoji, '🟩');

  const nearPerfect = calculateRelicScore({ guessedYear: -1300, exactYear: -1323, distanceKm: 250 });
  assert.equal(nearPerfect.hasResonanceBonus, true);
  assert.equal(
    nearPerfect.totalRoundScore,
    nearPerfect.chronoScore + nearPerfect.geoScore + RESONANCE_BONUS_PTS
  );

  const partialPinOnly = calculateRelicScore({ guessedYear: null, exactYear: 1600, distanceKm: 100 });
  assert.equal(partialPinOnly.chronoScore, 0);
  assert.ok(partialPinOnly.geoScore > 1800);
  assert.equal(partialPinOnly.hasResonanceBonus, false);

  const partialYearOnly = calculateRelicScore({ guessedYear: 1600, exactYear: 1600, distanceKm: null });
  assert.equal(partialYearOnly.geoScore, 0);
  assert.equal(partialYearOnly.chronoScore, MAX_AXIS_SCORE);

  assert.equal(formatYear(-1323), '1323 BCE');
  assert.equal(formatYear(15), '15 CE');
});

if (process.exitCode && process.exitCode !== 0) {
  console.error(`\nFailed with ${passed} passed.`);
  process.exit(process.exitCode);
} else {
  console.log(`\nAll ${passed} R.E.L.I.C. Sprint 2 unit tests passed!`);
}
