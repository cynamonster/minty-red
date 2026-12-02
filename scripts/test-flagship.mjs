#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  FLAGS_DATASET,
  LAYOUT_METADATA,
  MIN_FAIR_PALETTE_DISTANCE,
  computeFlagPaletteDistance,
  getAccessibleColorName,
  generateGameRound,
  generateQuestion,
  generateInfiniteFlagPool,
} from '../src/games/flagship/datasets/flags.js';
import {
  getVoyageNumber,
  getUtcCountdownParts,
  calculateRoundPoints,
  formatFlagshipShareText,
  getFlagshipRating,
} from '../src/games/flagship/utils/flagshipHelpers.js';
import { encodeChallenge, decodeChallenge } from '../src/shared/challenge/challengeCodec.js';

// Load pure seed helpers directly from playerStorage.js so we test the actual production implementation
// without pulling browser-only analytics modules into Node ESM.
const storageSource = fs.readFileSync(
  path.resolve(process.cwd(), 'src/shared/storage/playerStorage.js'),
  'utf8'
);
const pureStorageSlice = storageSource
  .replace(/^import .*$/gm, '')
  .replace(/export function /g, 'function ')
  .concat('\nreturn { getTodayKey, createPRNG, getDailySeed };');
const { createPRNG, getDailySeed } = new Function(pureStorageSlice)();

const FLAGS_DIR = path.resolve(process.cwd(), 'public', 'images', 'flags');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

test('Dataset has >= 160 sovereign flags across all 6 continents and 5 tiers', () => {
  assert.ok(FLAGS_DATASET.length >= 160, `Expected >= 160 flags, got ${FLAGS_DATASET.length}`);
  const continents = new Set(FLAGS_DATASET.map((f) => f.continent));
  assert.equal(continents.size, 6);
  for (let t = 1; t <= 5; t++) {
    const count = FLAGS_DATASET.filter((f) => f.tier === t).length;
    assert.ok(count >= 15, `Tier ${t} should have >= 15 flags, got ${count}`);
  }
});

test('Every flag has a valid local SVG, valid layout, proportions summing to 100, and zero split duplicate hexes', () => {
  const seenIds = new Set();
  for (const f of FLAGS_DATASET) {
    assert.ok(!seenIds.has(f.id), `Duplicate flag id: ${f.id}`);
    seenIds.add(f.id);
    assert.ok(LAYOUT_METADATA[f.layout], `Unknown layout "${f.layout}" for ${f.country}`);

    const svgPath = path.join(FLAGS_DIR, `${f.id}.svg`);
    assert.ok(fs.existsSync(svgPath), `Missing SVG asset: ${svgPath}`);
    const svgContent = fs.readFileSync(svgPath, 'utf8');
    assert.ok(svgContent.includes('<svg'), `Invalid SVG content for ${f.id}`);

    assert.equal(f.colors.length, f.proportions.length);
    assert.ok(f.colors.length >= 2 && f.colors.length <= 6);
    const uniqueColors = new Set(f.colors.map((c) => c.toUpperCase()));
    assert.equal(uniqueColors.size, f.colors.length, `Duplicate hex in ${f.country}: ${f.colors}`);

    const sum = f.proportions.reduce((a, b) => a + b, 0);
    assert.equal(sum, 100, `Proportions for ${f.country} sum to ${sum}, expected 100`);
  }
});

test('Previously inverted/broken iconic flags now have pixel-accurate dominant proportions', () => {
  const byId = Object.fromEntries(FLAGS_DATASET.map((f) => [f.id, f]));

  // Sweden: dominant blue (~70%), secondary yellow (~30%)
  assert.ok(byId.se.proportions[0] >= 65 && byId.se.proportions[0] <= 75);
  assert.equal(getAccessibleColorName(byId.se.colors[0]), 'Blue');

  // Finland: dominant white (~60%), secondary navy/blue (~40%)
  assert.ok(byId.fi.proportions[0] >= 55 && byId.fi.proportions[0] <= 66);
  assert.equal(getAccessibleColorName(byId.fi.colors[0]), 'White');

  // Denmark: dominant red (~76%), secondary white (~24%)
  assert.ok(byId.dk.proportions[0] >= 70 && byId.dk.proportions[0] <= 82);
  assert.equal(getAccessibleColorName(byId.dk.colors[0]), 'Red');

  // Canada: dominant red (~64% including maple leaf), white (~36%)
  assert.ok(byId.ca.proportions[0] >= 58 && byId.ca.proportions[0] <= 68);
  assert.equal(getAccessibleColorName(byId.ca.colors[0]), 'Red');

  // Japan: dominant white (~81%), crimson disc (~19%)
  assert.ok(byId.jp.proportions[0] >= 78 && byId.jp.proportions[0] <= 84);
  assert.equal(getAccessibleColorName(byId.jp.colors[0]), 'White');
});

test('P0 Daily seed changes day-to-day and safely ignores non-string click events', () => {
  const seed1 = getDailySeed('2026-12-01');
  const seed2 = getDailySeed('2026-12-02');
  const seed3 = getDailySeed('2026-12-03');
  assert.notEqual(seed1, seed2);
  assert.notEqual(seed2, seed3);
  assert.notEqual(seed1, 0);

  // Passing a React SyntheticEvent-like object must fall back to today's valid seed, never 0
  const todaySeed = getDailySeed();
  const fromSyntheticEvent = getDailySeed({ type: 'click', target: {}, nativeEvent: {} });
  assert.equal(fromSyntheticEvent, todaySeed);
  assert.notEqual(fromSyntheticEvent, 0);
});

test('Zero unfair indistinguishable flag collisions across 1,000 simulated daily rounds (5,000 questions)', () => {
  const byId = Object.fromEntries(FLAGS_DATASET.map((f) => [f.id, f]));
  const forbiddenPairs = [
    ['cn', 'vn'],
    ['id', 'sg'],
    ['au', 'nz'],
    ['fr', 'nl'],
    ['de', 'be'],
    ['ie', 'ci'],
  ];

  // Confirm those pairs are indeed detected as visually too close
  for (const [a, b] of forbiddenPairs) {
    const dist = computeFlagPaletteDistance(byId[a], byId[b]);
    assert.ok(
      dist < MIN_FAIR_PALETTE_DISTANCE,
      `Expected ${a}/${b} distance (${dist.toFixed(1)}) < ${MIN_FAIR_PALETTE_DISTANCE}`
    );
  }

  for (let day = 1; day <= 1000; day++) {
    const prng = createPRNG(day * 7919);
    const round = generateGameRound(5, FLAGS_DATASET, prng);
    assert.equal(round.length, 5);

    // Check tier escalation 1 -> 2 -> 3 -> 4 -> 5
    for (let i = 0; i < 5; i++) {
      assert.equal(round[i].target.tier, i + 1);
      assert.equal(round[i].options.length, 4);
      const optionIds = new Set(round[i].options.map((o) => o.id));
      assert.equal(optionIds.size, 4);
      assert.ok(optionIds.has(round[i].target.id));

      for (const opt of round[i].options) {
        if (opt.id === round[i].target.id) continue;
        const dist = computeFlagPaletteDistance(round[i].target, opt);
        assert.ok(
          dist >= MIN_FAIR_PALETTE_DISTANCE,
          `Unfair distractor pair ${round[i].target.id}/${opt.id} (dist=${dist.toFixed(1)})`
        );
      }
    }
  }
});

test('Explicit checks: Australia never gets NZ, China never gets Vietnam, Indonesia never gets Singapore', () => {
  const byId = Object.fromEntries(FLAGS_DATASET.map((f) => [f.id, f]));
  const checks = [
    ['au', 'nz'],
    ['nz', 'au'],
    ['cn', 'vn'],
    ['vn', 'cn'],
    ['id', 'sg'],
    ['sg', 'id'],
  ];
  for (const [targetId, bannedId] of checks) {
    for (let run = 0; run < 100; run++) {
      const q = generateQuestion(byId[targetId], FLAGS_DATASET, createPRNG(run + 42));
      assert.ok(
        !q.options.some((o) => o.id === bannedId),
        `${targetId} should never pair with ${bannedId}`
      );
    }
  }
});

test('Scoring formula applies speed bonus, clue penalties, and 150-point floor cleanly', () => {
  assert.equal(calculateRoundPoints({ isCorrect: false, elapsed: 1 }), 0);
  assert.equal(calculateRoundPoints({ isCorrect: true, elapsed: 0 }), 1000);
  assert.equal(calculateRoundPoints({ isCorrect: true, elapsed: 12.5 }), 750);
  assert.equal(
    calculateRoundPoints({ isCorrect: true, elapsed: 0, usedRegionClue: true }),
    800
  );
  assert.equal(
    calculateRoundPoints({ isCorrect: true, elapsed: 0, usedLayoutClue: true }),
    650
  );
  assert.equal(
    calculateRoundPoints({
      isCorrect: true,
      elapsed: 24,
      usedRegionClue: true,
      usedLayoutClue: true,
    }),
    150
  );
});

test('Voyage number, UTC countdown, share text, and exact-seed 1v1 challenge round-trip work', () => {
  assert.equal(getVoyageNumber('2026-01-01'), 1);
  assert.equal(getVoyageNumber('2026-12-01'), 335);

  const cd = getUtcCountdownParts(Date.UTC(2026, 11, 1, 12, 30, 0));
  assert.equal(cd.hours, 11);
  assert.equal(cd.minutes, 30);
  assert.equal(cd.seconds, 0);

  const seed = getDailySeed('2026-12-01');
  const code = encodeChallenge('flagship', seed, 4320, 14.3);
  const decoded = decodeChallenge(code);
  assert.equal(decoded.gameSlug, 'flagship');
  assert.equal(decoded.seed, seed);
  assert.equal(decoded.challengerScore, 4320);

  // Both challenger and friend get identical 5 flags from decoded seed
  const r1 = generateGameRound(5, FLAGS_DATASET, createPRNG(seed)).map((q) => q.target.id);
  const r2 = generateGameRound(5, FLAGS_DATASET, createPRNG(decoded.seed)).map((q) => q.target.id);
  assert.deepEqual(r1, r2);

  const shareText = formatFlagshipShareText({
    mode: 'daily',
    voyageNumber: 335,
    totalScore: 4320,
    totalTime: 14.3,
    streak: 5,
    history: [
      { correct: true, usedClue: false, timeSpent: 2.1 },
      { correct: true, usedClue: false, timeSpent: 6.5 },
      { correct: true, usedClue: true, timeSpent: 8.0 },
      { correct: false, usedClue: false, timeSpent: 5.2 },
      { correct: true, usedClue: false, timeSpent: 3.8 },
    ],
    challengeUrl: 'https://minty.red/flagship?c=test',
  });
  assert.ok(shareText.includes('FLAGSHIP #335'));
  assert.ok(shareText.includes('🟩 🟩 🟨 🟥 🟩'));
  assert.ok(!shareText.includes('⚡'));
  assert.ok(shareText.includes('5 Day Streak'));

  assert.equal(getFlagshipRating({ mode: 'daily', correctCount: 5, totalCount: 5 }).title, 'Fleet Admiral');
});

test('Infinite mode pool starts easy (Tier 1) and escalates gradually in difficulty', () => {
  const pool = generateInfiniteFlagPool(FLAGS_DATASET, createPRNG(12345));
  assert.equal(pool.length, FLAGS_DATASET.length);
  assert.equal(new Set(pool.map((f) => f.id)).size, FLAGS_DATASET.length);

  // First 5 flags should all be Tier 1 (Iconic)
  for (const f of pool.slice(0, 5)) {
    assert.equal(f.tier, 1, `Expected initial flag ${f.country} to be Tier 1`);
  }

  // Average tier should increase across quartiles of the run
  const avgTier = (slice) => slice.reduce((sum, f) => sum + f.tier, 0) / slice.length;
  const q1 = avgTier(pool.slice(0, 20));
  const q2 = avgTier(pool.slice(20, 60));
  const q3 = avgTier(pool.slice(60, 110));
  const q4 = avgTier(pool.slice(110));
  assert.ok(q1 < q2 && q2 < q3 && q3 < q4, `Expected monotonic tier ramp: ${q1}, ${q2}, ${q3}, ${q4}`);
});

console.log(`\nAll ${passed} Flagship v3 unit test suites passed!`);
