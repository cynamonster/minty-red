// Automated unit test suite for R.E.L.I.C. Sprint 1 overhaul
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RELIC_ARTIFACTS,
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
} from '../src/games/relic/datasets/artifacts.js';
import {
  encodeChallenge,
  decodeChallenge,
} from '../src/shared/challenge/challengeCodec.js';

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

// Forbidden location/culture/loanword spoiler tokens in pre-reveal observable lab specs
const LAB_SPEC_FORBIDDEN_TOKENS = [
  'pounamu',
  'pāua',
  'paua',
  'gogok',
  'akkadian',
  'nanban',
  'spondylus',
  'toromiro',
  'smalti',
  'champlevé',
  'new zealand',
  'egypt',
  'china',
  'mexico',
  'peru',
  'greece',
  'japan',
  'nigeria',
  'korea',
  'italy',
  'iraq',
  'germany',
  'ukraine',
  'pakistan',
  'south africa',
  'england',
  'london',
  'thames',
  'benin',
  'babylon',
  'tutankhamun',
  'pakal',
  'tiberius',
  'agamemnon',
  'justinian',
  'cyrus',
  'aztec',
  'inca',
  'maya',
  'minoan',
  'olmec',
  'scythian',
  'maori',
  'māori',
  'silla',
  'chavín',
  'chavin',
  'sutton hoo',
  'rosetta',
  'ishtar',
  'mapungubwe',
  'gandhara',
  'rapa nui',
  'easter island',
];

test('All 25 artifacts have complete observable lab specs and existing image assets', () => {
  assert.equal(RELIC_ARTIFACTS.length, 25);
  const seenIds = new Set();

  for (const a of RELIC_ARTIFACTS) {
    assert.ok(a.id && !seenIds.has(a.id), `Duplicate or missing id: ${a.id}`);
    seenIds.add(a.id);

    assert.ok(a.objectType && a.objectType.length >= 4, `Missing objectType for ${a.id}`);
    assert.ok(a.labMaterial && a.labMaterial.length >= 8, `Missing labMaterial for ${a.id}`);
    assert.ok(a.dimensions && a.dimensions.length >= 6, `Missing dimensions for ${a.id}`);

    // Coordinate sanity
    assert.ok(a.coordinates.lat >= -90 && a.coordinates.lat <= 90, `Invalid lat for ${a.id}`);
    assert.ok(a.coordinates.lng >= -180 && a.coordinates.lng <= 180, `Invalid lng for ${a.id}`);

    // Image asset exists on disk
    const imgPath = path.resolve('public', a.imageUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(imgPath), `Missing image asset on disk: ${imgPath}`);

    // Spoiler scan across all pre-reveal fields
    const preRevealText = `${a.objectType} ${a.labMaterial} ${a.dimensions}`.toLowerCase();
    for (const token of LAB_SPEC_FORBIDDEN_TOKENS) {
      assert.ok(
        !preRevealText.includes(token),
        `Spoiler token "${token}" found in pre-reveal fields for ${a.id}: "${preRevealText}"`
      );
    }
  }
});

test('getDailyDeck produces zero intra-day and zero inter-day repeats across a full 5-day cycle', () => {
  const baseDay = dateKeyToDayIndex('2026-12-01');
  const cycleStart = baseDay - (baseDay % 5);
  const seenAcrossCycle = new Set();

  for (let offset = 0; offset < 5; offset++) {
    const deck = getDailyDeck(RELIC_ARTIFACTS, cycleStart + offset);
    assert.equal(deck.length, ROUNDS_PER_GAME);
    const daySet = new Set(deck.map((r) => r.id));
    assert.equal(daySet.size, ROUNDS_PER_GAME, 'Duplicate inside single daily deck');
    for (const id of daySet) {
      assert.ok(!seenAcrossCycle.has(id), `Inter-day repeat found in cycle: ${id}`);
      seenAcrossCycle.add(id);
    }
  }
  assert.equal(seenAcrossCycle.size, RELIC_ARTIFACTS.length);
});

test('dateKeyToDayIndex / dayIndexToDateKey / getRelicPuzzleNumber are deterministic', () => {
  const key = '2026-12-01';
  const idx = dateKeyToDayIndex(key);
  assert.equal(dayIndexToDateKey(idx), key);
  assert.equal(getRelicPuzzleNumber('2026-11-28'), 1);
  assert.equal(getRelicPuzzleNumber('2026-12-01'), 4);

  const deckA = getDailyDeck(RELIC_ARTIFACTS, key).map((r) => r.id);
  const deckB = getDailyDeck(RELIC_ARTIFACTS, idx).map((r) => r.id);
  assert.deepEqual(deckA, deckB);
});

test('Challenge encode/decode guarantees exact 5-artifact parity for both Daily and Blitz', () => {
  // 1. Daily Challenge Parity
  const dayIdx = dateKeyToDayIndex('2026-12-01');
  const challengerDailyDeck = getDailyDeck(RELIC_ARTIFACTS, dayIdx).map((r) => r.id);
  const dailyCode = encodeChallenge('relic', dayIdx, 21400, 92.4, 'daily');
  const decodedDaily = decodeChallenge(dailyCode);
  assert.equal(decodedDaily.gameSlug, 'relic');
  assert.equal(decodedDaily.mode, 'daily');
  assert.equal(decodedDaily.seed, dayIdx);
  const friendDailyDeck = getDailyDeck(RELIC_ARTIFACTS, decodedDaily.seed).map((r) => r.id);
  assert.deepEqual(friendDailyDeck, challengerDailyDeck);

  // 2. Blitz Challenge Parity
  const blitzSeed = 482917364;
  const challengerBlitzDeck = getBlitzDeck(RELIC_ARTIFACTS, blitzSeed).map((r) => r.id);
  const blitzCode = encodeChallenge('relic', blitzSeed, 18250, 61.2, 'blitz');
  const decodedBlitz = decodeChallenge(blitzCode);
  assert.equal(decodedBlitz.gameSlug, 'relic');
  assert.equal(decodedBlitz.mode, 'blitz');
  assert.equal(decodedBlitz.seed, blitzSeed);
  const friendBlitzDeck = getBlitzDeck(RELIC_ARTIFACTS, decodedBlitz.seed).map((r) => r.id);
  assert.deepEqual(friendBlitzDeck, challengerBlitzDeck);
});

test('calculateRelicScore awards unclipped 5,000 max with Resonance Bonus and handles BCE/CE & partial timeouts', () => {
  // Perfect guess -> 2000 + 2000 + 1000 = 5000 exact
  const perfect = calculateRelicScore({ guessedYear: -1323, exactYear: -1323, distanceKm: 0 });
  assert.equal(perfect.chronoScore, MAX_AXIS_SCORE);
  assert.equal(perfect.geoScore, MAX_AXIS_SCORE);
  assert.equal(perfect.hasResonanceBonus, true);
  assert.equal(perfect.resonanceBonusPts, RESONANCE_BONUS_PTS);
  assert.equal(perfect.totalRoundScore, MAX_ROUND_SCORE);
  assert.equal(perfect.geoEmoji, '🟩');
  assert.equal(perfect.chronoEmoji, '🟩');

  // Near-perfect guess -> Resonance bonus is NEVER clipped
  const nearPerfect = calculateRelicScore({ guessedYear: -1300, exactYear: -1323, distanceKm: 250 });
  assert.equal(nearPerfect.hasResonanceBonus, true);
  assert.equal(
    nearPerfect.totalRoundScore,
    nearPerfect.chronoScore + nearPerfect.geoScore + RESONANCE_BONUS_PTS
  );

  // Partial timeout (pin placed, no year) -> scores geo only, no crash
  const partialPinOnly = calculateRelicScore({ guessedYear: null, exactYear: 1600, distanceKm: 100 });
  assert.equal(partialPinOnly.chronoScore, 0);
  assert.ok(partialPinOnly.geoScore > 1800);
  assert.equal(partialPinOnly.hasResonanceBonus, false);

  // Partial timeout (year entered, no pin) -> scores chrono only
  const partialYearOnly = calculateRelicScore({ guessedYear: 1600, exactYear: 1600, distanceKm: null });
  assert.equal(partialYearOnly.geoScore, 0);
  assert.equal(partialYearOnly.chronoScore, MAX_AXIS_SCORE);

  // BCE / CE formatting
  assert.equal(formatYear(-1323), '1323 BCE');
  assert.equal(formatYear(15), '15 CE');
});

if (process.exitCode && process.exitCode !== 0) {
  console.error(`\nFailed with ${passed} passed.`);
  process.exit(process.exitCode);
} else {
  console.log(`\nAll ${passed} R.E.L.I.C. unit tests passed!`);
}
