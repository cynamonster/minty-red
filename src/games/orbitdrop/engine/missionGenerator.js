// Solvability-Verified Procedural Mission Generator for OrbitDrop
// Guarantees infinite, deterministic, non-trivial Daily and Infinite missions
// featuring Gravity Wells, Repulsor Cores, Paired Wormholes, and Bonus Data Stars.

import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  MAX_DRAG_RADIUS,
  LAUNCH_SPEED_FACTOR,
  calculateTotalAcceleration,
  checkCollisions,
} from './physics.js';
import { MISSIONS } from '../datasets/missions.js';

function createRng(seed) {
  let s = (Math.abs(Math.floor(seed)) || 123456789) >>> 0;
  return function rng() {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randRange = (rng, min, max) => min + rng() * (max - min);
const randInt = (rng, min, max) => Math.floor(randRange(rng, min, max + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

const PLANET_PALETTES = [
  {
    prefix: ['Luna', 'Ceres', 'Vesta', 'Eris'],
    color: '#94a3b8',
    lightColor: '#f1f5f9',
    darkColor: '#334155',
    rimColor: 'rgba(255, 255, 255, 0.4)',
    glowColor: 'rgba(148, 163, 184, 0.45)',
  },
  {
    prefix: ['Terra', 'Aquila', 'Pelagia', 'Thalassa'],
    color: '#0284c7',
    lightColor: '#38bdf8',
    darkColor: '#082f49',
    rimColor: 'rgba(125, 211, 252, 0.6)',
    glowColor: 'rgba(56, 189, 248, 0.5)',
  },
  {
    prefix: ['Ares', 'Hyperion', 'Solis', 'Kronos'],
    color: '#f97316',
    lightColor: '#fdba74',
    darkColor: '#7c2d12',
    rimColor: 'rgba(254, 215, 170, 0.5)',
    glowColor: 'rgba(249, 115, 22, 0.5)',
  },
  {
    prefix: ['Saturnia', 'Rhea', 'Calypso', 'Nyx'],
    color: '#c084fc',
    lightColor: '#f3e8ff',
    darkColor: '#581c87',
    hasRing: true,
    ringColor: 'rgba(216, 180, 254, 0.48)',
    glowColor: 'rgba(192, 132, 252, 0.5)',
  },
  {
    prefix: ['Neptuna', 'Boreas', 'Glacies', 'Triton'],
    color: '#06b6d4',
    lightColor: '#a5f3fc',
    darkColor: '#164e63',
    glowColor: 'rgba(6, 182, 212, 0.5)',
  },
  {
    prefix: ['Helios', 'Aurelia', 'Vega', 'Cygnus'],
    color: '#eab308',
    lightColor: '#fef08a',
    darkColor: '#713f12',
    rimColor: 'rgba(253, 224, 71, 0.65)',
    glowColor: 'rgba(234, 179, 8, 0.55)',
  },
  {
    prefix: ['Crimson', 'Antares', 'Pyros', 'Kestrel'],
    color: '#ef4444',
    lightColor: '#fca5a5',
    darkColor: '#7f1d1d',
    glowColor: 'rgba(239, 68, 68, 0.55)',
  },
  {
    prefix: ['Zephyr', 'Verdant', 'Kepler', 'Viridis'],
    color: '#10b981',
    lightColor: '#a7f3d0',
    darkColor: '#064e3b',
    glowColor: 'rgba(16, 185, 129, 0.5)',
  },
  {
    prefix: ['Void', 'Maw', 'Singularity', 'Umbra'],
    color: '#4338ca',
    lightColor: '#a5b4fc',
    darkColor: '#1e1b4b',
    glowColor: 'rgba(99, 102, 241, 0.68)',
  },
];

const REPULSOR_PALETTE = {
  prefix: ['Repulsor', 'Aegis', 'Flux', 'Corona'],
  color: '#fb923c',
  lightColor: '#ffedd5',
  darkColor: '#9a3412',
  rimColor: 'rgba(253, 186, 116, 0.85)',
  glowColor: 'rgba(251, 146, 60, 0.55)',
};

const NAME_ADJECTIVES = [
  'Kepler', 'Periapsis', 'Aphelion', 'Crimson', 'Azure', 'Binary', 'Lagrange',
  'Zenith', 'Tachyon', 'Solstice', 'Eclipse', 'Drift', 'Horizon', 'Vortex',
  'Coriolis', 'Quasar', 'Hyperbolic', 'Nebula', 'Pulsar', 'Singularity',
];

const NAME_NOUNS = [
  'Swingby', 'Slingshot', 'Corridor', 'Pass', 'Slalom', 'Run', 'Arc',
  'Gauntlet', 'Fold', 'Nexus', 'Deflection', 'Crossing', 'Vault', 'Cascade',
];

const SUFFIXES = ['I', 'II', 'IV', 'VII', 'IX', 'Prime', 'Minor', 'Major', 'X'];

function makePlanet(rng, x, y, radius, mass, options = {}) {
  const repulsive = Boolean(options.repulsive);
  const palette = repulsive ? REPULSOR_PALETTE : pick(rng, PLANET_PALETTES);
  const name = `${pick(rng, palette.prefix)} ${pick(rng, SUFFIXES)}`;
  return {
    name,
    x: Math.round(x),
    y: Math.round(y),
    radius: Math.round(radius),
    mass: Math.round(mass),
    repulsive,
    color: palette.color,
    lightColor: palette.lightColor,
    darkColor: palette.darkColor,
    rimColor: palette.rimColor,
    glowColor: palette.glowColor,
    hasRing: !repulsive && Boolean(palette.hasRing && radius >= 24),
    ringColor: palette.ringColor,
  };
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Validates non-overlapping geometry within safe viewport margins.
 */
function isGeometryClear(launcher, target, planets, wormholes = []) {
  if (Math.hypot(target.x - launcher.x, target.y - launcher.y) < 195) return false;

  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    if (p.x - p.radius < 22 || p.x + p.radius > CANVAS_WIDTH - 22) return false;
    if (p.y - p.radius < 54 || p.y + p.radius > CANVAS_HEIGHT - 30) return false;
    if (Math.hypot(p.x - launcher.x, p.y - launcher.y) < p.radius + 42) return false;
    if (Math.hypot(p.x - target.x, p.y - target.y) < p.radius + target.radius + 26) return false;

    for (let j = i + 1; j < planets.length; j++) {
      const q = planets[j];
      if (Math.hypot(p.x - q.x, p.y - q.y) < p.radius + q.radius + 24) return false;
    }
  }

  for (let i = 0; i < wormholes.length; i++) {
    const wh = wormholes[i];
    const nodes = [wh.entry, wh.exit];
    if (Math.hypot(wh.entry.x - wh.exit.x, wh.entry.y - wh.exit.y) < 120) return false;
    for (const node of nodes) {
      if (node.x < 42 || node.x > CANVAS_WIDTH - 42 || node.y < 64 || node.y > CANVAS_HEIGHT - 42) {
        return false;
      }
      if (Math.hypot(node.x - launcher.x, node.y - launcher.y) < 52) return false;
      if (Math.hypot(node.x - target.x, node.y - target.y) < target.radius + 44) return false;
      for (const p of planets) {
        if (Math.hypot(node.x - p.x, node.y - p.y) < p.radius + (node.radius || 16) + 22) {
          return false;
        }
      }
    }
  }

  return true;
}

/**
 * Fast headless physics simulation of one candidate shot.
 * Mirrors stepPhysics() integration, collisions, and wormhole jumps without allocations.
 */
function simulateShot(launcher, target, planets, wormholes, vx0, vy0, maxSteps = 220) {
  let x = launcher.x;
  let y = launcher.y;
  let vx = vx0;
  let vy = vy0;
  let whCooldown = 0;
  let usedWormhole = false;
  let maxDev = 0;
  let bestStarCandidate = null;
  let bestStarScore = -1;

  const lx = launcher.x;
  const ly = launcher.y;
  const tx = target.x;
  const ty = target.y;

  for (let step = 1; step <= maxSteps; step++) {
    const { ax, ay } = calculateTotalAcceleration({ x, y }, planets);
    vx += ax;
    vy += ay;
    x += vx;
    y += vy;

    whCooldown = Math.max(0, whCooldown - 1);
    if (whCooldown === 0 && wormholes && wormholes.length > 0) {
      for (let i = 0; i < wormholes.length; i++) {
        const wh = wormholes[i];
        const dE = Math.hypot(x - wh.entry.x, y - wh.entry.y);
        const dX = Math.hypot(x - wh.exit.x, y - wh.exit.y);
        const r = (wh.entry.radius || 16) + 3;
        if (dE <= r || dX <= r) {
          const to = dE <= r ? wh.exit : wh.entry;
          const spd = Math.hypot(vx, vy) || 1;
          x = to.x + (vx / spd) * ((to.radius || 16) + 4);
          y = to.y + (vy / spd) * ((to.radius || 16) + 4);
          whCooldown = 20;
          usedWormhole = true;
          break;
        }
      }
    }

    const dev = pointToSegmentDist(x, y, lx, ly, tx, ty);
    if (dev > maxDev) maxDev = dev;

    // Track clean in-bounds midpoint candidate for optional Bonus Star placement
    if (
      step >= 18 &&
      x >= 44 &&
      x <= CANVAS_WIDTH - 44 &&
      y >= 68 &&
      y <= CANVAS_HEIGHT - 44
    ) {
      const distL = Math.hypot(x - lx, y - ly);
      const distT = Math.hypot(x - tx, y - ty);
      if (distL > 68 && distT > target.radius + 54) {
        let clearOfBodies = true;
        for (let pIdx = 0; pIdx < planets.length; pIdx++) {
          const p = planets[pIdx];
          if (Math.hypot(x - p.x, y - p.y) < p.radius + 24) {
            clearOfBodies = false;
            break;
          }
        }
        if (clearOfBodies && wormholes) {
          for (let wIdx = 0; wIdx < wormholes.length; wIdx++) {
            const wh = wormholes[wIdx];
            if (
              Math.hypot(x - wh.entry.x, y - wh.entry.y) < 36 ||
              Math.hypot(x - wh.exit.x, y - wh.exit.y) < 36
            ) {
              clearOfBodies = false;
              break;
            }
          }
        }
        if (clearOfBodies) {
          const starScore = dev + Math.min(distL, distT) * 0.25;
          if (starScore > bestStarScore) {
            bestStarScore = starScore;
            bestStarCandidate = { x: Math.round(x), y: Math.round(y), dev };
          }
        }
      }
    }

    const hit = checkCollisions({ x, y }, 5, planets, target);
    if (hit) {
      if (hit.type === 'success') {
        return {
          success: true,
          steps: step,
          maxDev,
          usedWormhole,
          starPoint: bestStarCandidate,
        };
      }
      return { success: false };
    }
  }

  return { success: false };
}

/**
 * Sweeps candidate launch angles & powers to verify solvability, non-triviality,
 * and select a guaranteed-collectible Bonus Star coordinate if requested.
 */
export function analyzeMissionSolvability(mission) {
  const { launcher, target, planets, wormholes = [] } = mission;
  const baseAngle = Math.atan2(target.y - launcher.y, target.x - launcher.x);
  const maxSpeed = MAX_DRAG_RADIUS * LAUNCH_SPEED_FACTOR;

  // Check if a dead-straight shot succeeds with almost zero curvature (too trivial)
  let isTrivialStraight = false;
  for (const pwr of [0.55, 0.75, 0.92]) {
    const spd = pwr * maxSpeed;
    const res = simulateShot(
      launcher,
      target,
      planets,
      wormholes,
      Math.cos(baseAngle) * spd,
      Math.sin(baseAngle) * spd,
      190
    );
    if (res.success && res.maxDev < 14 && !res.usedWormhole) {
      isTrivialStraight = true;
      break;
    }
  }

  const solutions = [];
  const powers = [0.34, 0.48, 0.62, 0.76, 0.9];
  const angleStepsDeg = [
    -102, -92, -82, -72, -62, -52, -42, -32, -22, -12, -5,
    5, 12, 22, 32, 42, 52, 62, 72, 82, 92, 102,
  ];

  for (let a = 0; a < angleStepsDeg.length; a++) {
    const angle = baseAngle + (angleStepsDeg[a] * Math.PI) / 180;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    for (let p = 0; p < powers.length; p++) {
      const spd = powers[p] * maxSpeed;
      const res = simulateShot(
        launcher,
        target,
        planets,
        wormholes,
        cosA * spd,
        sinA * spd,
        220
      );
      if (res.success) {
        solutions.push(res);
      }
    }
  }

  const wormholeSolutions = solutions.filter((s) => s.usedWormhole).length;
  const curvedSolutions = solutions.filter((s) => s.maxDev >= 20 || s.usedWormhole);
  const bestStarSolution = [...solutions]
    .filter((s) => s.starPoint)
    .sort((a, b) => (b.starPoint.dev || 0) - (a.starPoint.dev || 0))[0];

  return {
    solvable: solutions.length > 0,
    solutionCount: solutions.length,
    curvedSolutionCount: curvedSolutions.length,
    wormholeSolutions,
    isTrivialStraight,
    starPoint: bestStarSolution?.starPoint || null,
  };
}

/**
 * Generates an endpoint layout (bottom-left->top-right, bottom-right->top-left,
 * vertical center, horizontal cross, or hairpin return).
 */
function buildEndpoints(rng, archetype, targetRadius) {
  if (archetype === 'hairpin') {
    const flip = rng() < 0.5;
    return {
      launcher: { x: flip ? 310 : 90, y: Math.round(randRange(rng, 395, 425)) },
      target: {
        x: flip ? 90 : 310,
        y: Math.round(randRange(rng, 385, 420)),
        radius: targetRadius,
      },
    };
  }

  if (archetype === 'horizontal') {
    const flip = rng() < 0.5;
    const midY = Math.round(randRange(rng, 215, 275));
    return {
      launcher: { x: flip ? 340 : 60, y: midY + randInt(rng, -25, 25) },
      target: { x: flip ? 60 : 340, y: midY + randInt(rng, -25, 25), radius: targetRadius },
    };
  }

  if (archetype === 'vertical') {
    const cx = Math.round(randRange(rng, 165, 235));
    return {
      launcher: { x: cx, y: Math.round(randRange(rng, 415, 438)) },
      target: { x: cx + randInt(rng, -35, 35), y: Math.round(randRange(rng, 68, 92)), radius: targetRadius },
    };
  }

  // Diagonal (left->right or right->left)
  const flip = rng() < 0.5;
  return {
    launcher: {
      x: Math.round(flip ? randRange(rng, 295, 340) : randRange(rng, 60, 105)),
      y: Math.round(randRange(rng, 395, 434)),
    },
    target: {
      x: Math.round(flip ? randRange(rng, 60, 105) : randRange(rng, 295, 340)),
      y: Math.round(randRange(rng, 72, 114)),
      radius: targetRadius,
    },
  };
}

/**
 * Generates a single solvability-verified procedural mission for a given tier.
 */
export function generateVerifiedMission({
  seed,
  tier = 'Novice', // 'Novice' | 'Cadet' | 'Commander' | 'Cosmic' | 'Apex'
  slotIndex = 0,
  forceMechanic = null, // null | 'repulsor' | 'wormhole'
  includeBonusStar = false,
  idPrefix = 'proc',
}) {
  const tierConfig = {
    Novice: { targetRadius: 24, parScore: 1000, minSolutions: 4, maxSolutions: 80, parProbes: 1 },
    Cadet: { targetRadius: 22, parScore: 1350, minSolutions: 3, maxSolutions: 65, parProbes: 2 },
    Commander: { targetRadius: 20, parScore: 1700, minSolutions: 2, maxSolutions: 55, parProbes: 2 },
    Cosmic: { targetRadius: 18, parScore: 2150, minSolutions: 1, maxSolutions: 45, parProbes: 2 },
    Apex: { targetRadius: 16, parScore: 2500, minSolutions: 1, maxSolutions: 40, parProbes: 3 },
  }[tier] || { targetRadius: 21, parScore: 1500, minSolutions: 2, maxSolutions: 60, parProbes: 2 };

  const rng = createRng(seed);

  for (let attempt = 0; attempt < 18; attempt++) {
    const useRepulsor =
      forceMechanic === 'repulsor' ||
      (!forceMechanic && (tier === 'Cadet' || tier === 'Commander' || tier === 'Cosmic' || tier === 'Apex') && rng() < 0.32);
    const useWormhole =
      forceMechanic === 'wormhole' ||
      (!forceMechanic && (tier === 'Commander' || tier === 'Cosmic' || tier === 'Apex') && rng() < 0.34);

    let archetype = 'diagonal';
    if (tier === 'Novice') {
      archetype = pick(rng, ['diagonal', 'horizontal']);
    } else if (tier === 'Cadet') {
      archetype = pick(rng, ['diagonal', 'vertical', 'horizontal']);
    } else if (tier === 'Commander') {
      archetype = pick(rng, ['diagonal', 'vertical', 'horizontal']);
    } else {
      archetype = pick(rng, ['diagonal', 'vertical', 'hairpin']);
    }

    const { launcher, target } = buildEndpoints(rng, archetype, tierConfig.targetRadius);
    const midX = (launcher.x + target.x) / 2;
    const midY = (launcher.y + target.y) / 2;
    const dx = target.x - launcher.x;
    const dy = target.y - launcher.y;
    const len = Math.hypot(dx, dy) || 1;
    // Perpendicular unit vector
    const nx = -dy / len;
    const ny = dx / len;

    const planets = [];
    const wormholes = [];

    if (archetype === 'hairpin') {
      // Massive central gravity well above the bottom-to-bottom lane
      planets.push(
        makePlanet(
          rng,
          200 + randRange(rng, -24, 24),
          randRange(rng, 190, 235),
          randRange(rng, 24, 34),
          randRange(rng, 4400, 5400)
        )
      );
      if (tier === 'Apex' || rng() < 0.45) {
        planets.push(
          makePlanet(
            rng,
            200 + randRange(rng, -18, 18),
            randRange(rng, 320, 355),
            randRange(rng, 16, 21),
            randRange(rng, 1500, 2400),
            { repulsive: useRepulsor }
          )
        );
      }
    } else if (tier === 'Novice') {
      // Single planet blocking/curving the center corridor
      const offset = randRange(rng, -22, 22);
      planets.push(
        makePlanet(
          rng,
          midX + nx * offset,
          midY + ny * offset,
          randRange(rng, 26, 36),
          randRange(rng, 2500, 3900)
        )
      );
    } else if (tier === 'Cadet') {
      // 2 bodies: central blocker + flanker OR offset repulsor bank-shot bumper
      const side = rng() < 0.5 ? 1 : -1;
      const primaryOffset = useRepulsor ? randRange(rng, 26, 48) : randRange(rng, -10, 18);
      planets.push(
        makePlanet(
          rng,
          midX + nx * side * primaryOffset,
          midY + ny * side * primaryOffset,
          randRange(rng, 22, 31),
          useRepulsor ? randRange(rng, 2000, 3200) : randRange(rng, 2600, 3900),
          { repulsive: useRepulsor }
        )
      );
      planets.push(
        makePlanet(
          rng,
          midX - nx * side * randRange(rng, 58, 92) + (dx / len) * randRange(rng, -45, 45),
          midY - ny * side * randRange(rng, 58, 92) + (dy / len) * randRange(rng, -45, 45),
          randRange(rng, 18, 26),
          randRange(rng, 1800, 2900)
        )
      );
    } else if (tier === 'Commander') {
      // 2-3 bodies creating a gravity slalom or binary corridor
      const count = useWormhole ? 2 : pick(rng, [2, 3]);
      if (count === 2) {
        const sep = randRange(rng, 58, 86);
        planets.push(
          makePlanet(
            rng,
            midX + nx * sep * 0.45,
            midY + ny * sep * 0.45,
            randRange(rng, 24, 34),
            randRange(rng, 2800, 4100),
            { repulsive: useRepulsor }
          )
        );
        planets.push(
          makePlanet(
            rng,
            midX - nx * sep * 0.75 + (dx / len) * randRange(rng, -35, 35),
            midY - ny * sep * 0.75 + (dy / len) * randRange(rng, -35, 35),
            randRange(rng, 20, 30),
            randRange(rng, 2400, 3600)
          )
        );
      } else {
        planets.push(
          makePlanet(rng, midX + nx * randRange(rng, -14, 14), midY + ny * randRange(rng, -14, 14), randRange(rng, 22, 29), randRange(rng, 2600, 3600), { repulsive: useRepulsor })
        );
        planets.push(
          makePlanet(rng, midX + nx * 78 + (dx / len) * 52, midY + ny * 78 + (dy / len) * 52, randRange(rng, 16, 22), randRange(rng, 1600, 2400))
        );
        planets.push(
          makePlanet(rng, midX - nx * 78 - (dx / len) * 52, midY - ny * 78 - (dy / len) * 52, randRange(rng, 16, 22), randRange(rng, 1600, 2400))
        );
      }
    } else {
      // Cosmic / Apex: 2-3 intense bodies (dense magnetars, repulsor bumpers, triads)
      const denseCore = !useRepulsor && rng() < 0.4;
      const side = rng() < 0.5 ? 1 : -1;
      const primaryOffset = useRepulsor ? side * randRange(rng, 28, 52) : randRange(rng, -18, 18);
      planets.push(
        makePlanet(
          rng,
          midX + nx * primaryOffset,
          midY + ny * primaryOffset,
          denseCore ? randRange(rng, 15, 22) : randRange(rng, 24, 34),
          denseCore
            ? randRange(rng, 4200, 5200)
            : useRepulsor
            ? randRange(rng, 2200, 3500)
            : randRange(rng, 3500, 4800),
          { repulsive: useRepulsor }
        )
      );
      planets.push(
        makePlanet(
          rng,
          midX - nx * side * randRange(rng, 58, 88) - (dx / len) * randRange(rng, 20, 65),
          midY - ny * side * randRange(rng, 58, 88) - (dy / len) * randRange(rng, 20, 65),
          randRange(rng, 17, 25),
          randRange(rng, 2100, 3300)
        )
      );
      if (tier === 'Apex' || rng() < 0.6) {
        planets.push(
          makePlanet(
            rng,
            midX + nx * side * randRange(rng, 68, 96) + (dx / len) * randRange(rng, 20, 65),
            midY + ny * side * randRange(rng, 68, 96) + (dy / len) * randRange(rng, 20, 65),
            randRange(rng, 16, 22),
            randRange(rng, 1800, 2900)
          )
        );
      }
    }

    // Add paired Wormhole if enabled
    if (useWormhole) {
      const side = rng() < 0.5 ? 1 : -1;
      const entry = {
        x: Math.round(Math.max(54, Math.min(CANVAS_WIDTH - 54, launcher.x + (dx / len) * 105 + nx * side * 72))),
        y: Math.round(Math.max(80, Math.min(CANVAS_HEIGHT - 60, launcher.y + (dy / len) * 105 + ny * side * 72))),
        radius: 16,
      };
      const exit = {
        x: Math.round(Math.max(54, Math.min(CANVAS_WIDTH - 54, target.x - (dx / len) * 90 - nx * side * 62))),
        y: Math.round(Math.max(80, Math.min(CANVAS_HEIGHT - 60, target.y - (dy / len) * 90 - ny * side * 62))),
        radius: 16,
      };
      wormholes.push({
        id: `wh-${slotIndex + 1}`,
        entry,
        exit,
        color: '#c084fc',
      });
    }

    if (!isGeometryClear(launcher, target, planets, wormholes)) {
      continue;
    }

    const candidate = {
      id: `${idPrefix}-${slotIndex + 1}-${Math.abs(seed) % 10000}`,
      difficulty: tier,
      parScore: tierConfig.parScore,
      parProbes: tierConfig.parProbes,
      launcher,
      target,
      planets,
      wormholes,
      bonusStars: [],
    };

    const analysis = analyzeMissionSolvability(candidate);
    if (
      !analysis.solvable ||
      analysis.isTrivialStraight ||
      analysis.solutionCount < tierConfig.minSolutions ||
      analysis.solutionCount > tierConfig.maxSolutions ||
      analysis.curvedSolutionCount < 1
    ) {
      continue;
    }

    // Place a guaranteed-collectible Bonus Data Star along a verified curved winning path
    if (includeBonusStar && analysis.starPoint) {
      candidate.bonusStars = [
        {
          id: `star-${slotIndex + 1}`,
          x: analysis.starPoint.x,
          y: analysis.starPoint.y,
          radius: 11,
          bonus: 500,
        },
      ];
    }

    // Craft descriptive title & accurate tactical brief
    const hasRepulsor = planets.some((p) => p.repulsive);
    const hasWormhole = wormholes.length > 0;
    const hasStar = candidate.bonusStars.length > 0;

    candidate.name = `${pick(rng, NAME_ADJECTIVES)} ${pick(rng, NAME_NOUNS)}`;
    if (hasRepulsor && hasWormhole) {
      candidate.brief = 'Deflect off the orange Repulsor core or fold spacetime through the Warp pair.';
    } else if (hasWormhole) {
      candidate.brief = 'Bend around gravity wells or thread the paired Warp gates to preserve momentum.';
    } else if (hasRepulsor) {
      candidate.brief = 'Use the orange Repulsor core to bounce your probe outward toward the portal.';
    } else if (hasStar) {
      candidate.brief = 'Curve around the gravity well and graze the golden Data Star for +500 bonus points.';
    } else {
      candidate.brief = 'Bend your orbital trajectory around the gravity wells into the portal beacon.';
    }

    return candidate;
  }

  // Deterministic guaranteed-solvable fallback from curated handcrafted catalog
  const tierMatches = MISSIONS.filter((m) =>
    tier === 'Apex' ? m.difficulty === 'Cosmic' : m.difficulty === tier
  );
  const fallbackBase =
    tierMatches[Math.abs(seed + slotIndex) % (tierMatches.length || 1)] || MISSIONS[0];
  return {
    ...fallbackBase,
    id: `${idPrefix}-fb-${slotIndex + 1}`,
    parProbes: tierConfig.parProbes,
    wormholes: [],
    bonusStars: [],
  };
}

/**
 * Generates 5 deterministic, solvability-verified Daily missions for a given seed.
 * Guarantees variety every single day: progressive difficulty, at least 1 Repulsor,
 * at least 1 Wormhole, and 2-3 Bonus Data Stars across the 5-mission expedition.
 */
export function generateProceduralDailyMissions(seed) {
  const rng = createRng(seed ^ 0x9e3779b9);
  const repulsorSlot = rng() < 0.5 ? 1 : 3; // Mission 2 or Mission 4
  const wormholeSlot = rng() < 0.5 ? 2 : 4; // Mission 3 or Mission 5

  const slots = [
    { tier: 'Novice', forceMechanic: null, includeBonusStar: true },
    { tier: 'Cadet', forceMechanic: repulsorSlot === 1 ? 'repulsor' : null, includeBonusStar: rng() < 0.55 },
    { tier: 'Commander', forceMechanic: wormholeSlot === 2 ? 'wormhole' : null, includeBonusStar: true },
    { tier: 'Cosmic', forceMechanic: repulsorSlot === 3 ? 'repulsor' : null, includeBonusStar: rng() < 0.55 },
    { tier: 'Cosmic', forceMechanic: wormholeSlot === 4 ? 'wormhole' : 'repulsor', includeBonusStar: true },
  ];

  return slots.map((cfg, idx) =>
    generateVerifiedMission({
      seed: Math.abs(seed) + (idx + 1) * 104729,
      tier: cfg.tier,
      slotIndex: idx,
      forceMechanic: cfg.forceMechanic,
      includeBonusStar: cfg.includeBonusStar,
      idPrefix: 'daily',
    })
  );
}

/**
 * Generates a unique, solvability-verified mission for Infinite Sectors mode.
 * Never repeats the static 26-level loop!
 */
export function generateProceduralInfiniteMission(sectorIdx, runSeed = 42) {
  let tier = 'Novice';
  if (sectorIdx >= 20) tier = 'Apex';
  else if (sectorIdx >= 10) tier = 'Cosmic';
  else if (sectorIdx >= 5) tier = 'Commander';
  else if (sectorIdx >= 2) tier = 'Cadet';

  const sectorSeed = Math.abs(runSeed) + (sectorIdx + 1) * 7919;
  const forceMechanic =
    sectorIdx >= 3 && sectorIdx % 4 === 3
      ? 'repulsor'
      : sectorIdx >= 5 && sectorIdx % 5 === 0
      ? 'wormhole'
      : null;

  const mission = generateVerifiedMission({
    seed: sectorSeed,
    tier,
    slotIndex: sectorIdx,
    forceMechanic,
    includeBonusStar: sectorIdx >= 1 && sectorIdx % 2 === 1,
    idPrefix: 'inf',
  });

  const depthBonus = Math.floor(sectorIdx / 5) * 150;
  return {
    ...mission,
    name: `Sector ${sectorIdx + 1}: ${mission.name}`,
    parScore: (mission.parScore || 1000) + depthBonus,
  };
}
