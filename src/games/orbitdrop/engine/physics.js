// 2D Keplerian Gravity Physics Engine for OrbitDrop
// Calculates gravitational pull: a = -G * M * (r / |r|^3)
// Supports multi-body systems, real-time predictive trajectory arcs, and collision detection.

export const DEFAULT_G = 1.0;
export const SOFTENING_SQ = 144; // Softening parameter (epsilon^2) to prevent numerical singularities
export const MAX_DRAG_RADIUS = 110;
export const LAUNCH_SPEED_FACTOR = 0.082;
export const CANVAS_WIDTH = 400;
export const CANVAS_HEIGHT = 480;
export const OFFSCREEN_INDICATOR_MARGIN = 18; // Shared threshold for off-screen indicator & escape reset glow

/**
 * Calculates acceleration vector acting on a probe from a single celestial body.
 * Attractive: a = +G * M * (r / |r|^3) toward planet center.
 * Repulsive (anti-gravity core): pushes probe radially outward.
 */
export function calculatePlanetAcceleration(probePos, planet, G = DEFAULT_G) {
  const dx = planet.x - probePos.x;
  const dy = planet.y - probePos.y;
  const distSq = dx * dx + dy * dy + SOFTENING_SQ;
  const dist = Math.sqrt(distSq);
  const sign = planet.repulsive ? -1 : 1;
  const force = (sign * G * Math.abs(planet.mass)) / (distSq * dist);
  return {
    ax: dx * force,
    ay: dy * force,
  };
}

/**
 * Calculates sum of gravitational accelerations from all celestial bodies.
 */
export function calculateTotalAcceleration(probePos, planets, G = DEFAULT_G) {
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < planets.length; i++) {
    const acc = calculatePlanetAcceleration(probePos, planets[i], G);
    ax += acc.ax;
    ay += acc.ay;
  }
  return { ax, ay };
}

export const DEFAULT_PHYSICS_BOUNDS = {
  minX: -720,
  maxX: 1120,
  minY: -760,
  maxY: 1240,
};

export const ESCAPE_CHECK_OFFSCREEN_MARGIN = 95; // Allow generous off-screen orbital swings before escape-velocity discard

export const ORBIT_THEMES = {
  default: {
    id: 'default',
    name: 'Cosmic Void',
    description: 'Deep navy void with radiant cyan orbit tracers and azure spacetime warp',
    badge: 'DEFAULT',
    unlockType: 'default',
    unlockReq: 0,
    unlockDesc: 'Unlocked by default',
    probeColor: '#38bdf8',
    probeCore: '#f0f9ff',
    shadowColor: '#0284c7',
    accentColor: '#38bdf8',
    gridColor: 'rgba(56, 189, 248, 0.22)',
    gridRipple: 'rgba(56, 189, 248, 0.45)',
    portalOuterGlow: 'rgba(56, 189, 248, 0.55)',
    portalRing1: '#38bdf8',
    portalRing2: '#7dd3fc',
    portalCore: '#f0f9ff',
    portalLabel: '#38bdf8',
    portalParticles: ['#38bdf8', '#7dd3fc', '#bae6fd', '#ffffff'],
    frameBorder: 'rgba(56, 189, 248, 0.45)',
    frameGlow: 'rgba(14, 165, 233, 0.25)',
    menuBgTint: 'rgba(14, 165, 233, 0.15)',
    buttonGrad: 'from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400',
  },
  emerald: {
    id: 'emerald',
    name: 'Tachyon Matrix',
    description: 'Relativistic emerald tachyon grid with quantum green spacetime ripples',
    badge: '3-DAY STREAK',
    unlockType: 'streak',
    unlockReq: 3,
    unlockDesc: 'Reach a 3-day daily streak',
    probeColor: '#10b981',
    probeCore: '#ecfdf5',
    shadowColor: '#059669',
    accentColor: '#10b981',
    gridColor: 'rgba(16, 185, 129, 0.24)',
    gridRipple: 'rgba(52, 211, 153, 0.48)',
    portalOuterGlow: 'rgba(16, 185, 129, 0.6)',
    portalRing1: '#10b981',
    portalRing2: '#6ee7b7',
    portalCore: '#ecfdf5',
    portalLabel: '#10b981',
    portalParticles: ['#10b981', '#34d399', '#a7f3d0', '#ffffff'],
    frameBorder: 'rgba(16, 185, 129, 0.5)',
    frameGlow: 'rgba(16, 185, 129, 0.3)',
    menuBgTint: 'rgba(16, 185, 129, 0.16)',
    buttonGrad: 'from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400',
  },
  synthwave: {
    id: 'synthwave',
    name: 'Nebula Synthwave',
    description: 'Retro-futuristic cyberpunk magenta with deep neon violet spacetime distortion',
    badge: '5-DAY STREAK',
    unlockType: 'streak',
    unlockReq: 5,
    unlockDesc: 'Reach a 5-day daily streak',
    probeColor: '#ec4899',
    probeCore: '#fdf2f8',
    shadowColor: '#d946ef',
    accentColor: '#ec4899',
    gridColor: 'rgba(236, 72, 153, 0.26)',
    gridRipple: 'rgba(217, 70, 239, 0.5)',
    portalOuterGlow: 'rgba(217, 70, 239, 0.6)',
    portalRing1: '#ec4899',
    portalRing2: '#f472b6',
    portalCore: '#fdf2f8',
    portalLabel: '#f472b6',
    portalParticles: ['#ec4899', '#d946ef', '#f472b6', '#ffffff'],
    frameBorder: 'rgba(236, 72, 153, 0.52)',
    frameGlow: 'rgba(217, 70, 239, 0.35)',
    menuBgTint: 'rgba(217, 70, 239, 0.18)',
    buttonGrad: 'from-fuchsia-500 to-pink-500 hover:from-fuchsia-400 hover:to-pink-400',
  },
  supernova: {
    id: 'supernova',
    name: 'Supernova Flare',
    description: 'Blazing solar corona gold with thermonuclear amber spacetime ripples',
    badge: '10-DAY STREAK',
    unlockType: 'streak',
    unlockReq: 10,
    unlockDesc: 'Reach a 10-day daily streak',
    probeColor: '#f59e0b',
    probeCore: '#fffbeb',
    shadowColor: '#ea580c',
    accentColor: '#f59e0b',
    gridColor: 'rgba(245, 158, 11, 0.25)',
    gridRipple: 'rgba(251, 146, 60, 0.5)',
    portalOuterGlow: 'rgba(245, 158, 11, 0.6)',
    portalRing1: '#f59e0b',
    portalRing2: '#fde047',
    portalCore: '#fffbeb',
    portalLabel: '#f59e0b',
    portalParticles: ['#f59e0b', '#f97316', '#fde047', '#ffffff'],
    frameBorder: 'rgba(245, 158, 11, 0.52)',
    frameGlow: 'rgba(245, 158, 11, 0.35)',
    menuBgTint: 'rgba(245, 158, 11, 0.16)',
    buttonGrad: 'from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400',
  },
  pulsar: {
    id: 'pulsar',
    name: 'Void Pulsar',
    description: 'High-energy magnetic pulsar emissions with ultraviolet gravity wells',
    badge: 'SECTOR 25',
    unlockType: 'sector',
    unlockReq: 25,
    unlockDesc: 'Reach Sector 25 in Infinite',
    probeColor: '#a855f7',
    probeCore: '#faf5ff',
    shadowColor: '#7c3aed',
    accentColor: '#a855f7',
    gridColor: 'rgba(168, 85, 247, 0.25)',
    gridRipple: 'rgba(192, 132, 252, 0.5)',
    portalOuterGlow: 'rgba(168, 85, 247, 0.6)',
    portalRing1: '#a855f7',
    portalRing2: '#c084fc',
    portalCore: '#faf5ff',
    portalLabel: '#c084fc',
    portalParticles: ['#a855f7', '#818cf8', '#e9d5ff', '#ffffff'],
    frameBorder: 'rgba(168, 85, 247, 0.52)',
    frameGlow: 'rgba(124, 58, 237, 0.35)',
    menuBgTint: 'rgba(168, 85, 247, 0.16)',
    buttonGrad: 'from-purple-500 to-indigo-500 hover:from-purple-400 hover:to-indigo-400',
  },
  singularity: {
    id: 'singularity',
    name: 'Event Horizon',
    description: 'Gravitational singularity horizon with intense crimson relativistic curvature',
    badge: 'SECTOR 50',
    unlockType: 'sector',
    unlockReq: 50,
    unlockDesc: 'Reach Sector 50 in Infinite',
    probeColor: '#ef4444',
    probeCore: '#fef2f2',
    shadowColor: '#b91c1c',
    accentColor: '#ef4444',
    gridColor: 'rgba(239, 68, 68, 0.28)',
    gridRipple: 'rgba(248, 113, 113, 0.55)',
    portalOuterGlow: 'rgba(239, 68, 68, 0.65)',
    portalRing1: '#ef4444',
    portalRing2: '#f87171',
    portalCore: '#fef2f2',
    portalLabel: '#ef4444',
    portalParticles: ['#ef4444', '#dc2626', '#fca5a5', '#ffffff'],
    frameBorder: 'rgba(239, 68, 68, 0.58)',
    frameGlow: 'rgba(220, 38, 38, 0.4)',
    menuBgTint: 'rgba(239, 68, 68, 0.18)',
    buttonGrad: 'from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400',
  },
  prismatic: {
    id: 'prismatic',
    name: 'Chronos Apex',
    description: 'Apex celestial singularity with iridescent multi-spectrum spacetime refraction',
    badge: 'SECTOR 100',
    unlockType: 'sector',
    unlockReq: 100,
    unlockDesc: 'Reach Sector 100 in Infinite',
    probeColor: '#38bdf8',
    probeCore: '#ffffff',
    shadowColor: '#ec4899',
    accentColor: '#ec4899',
    gridColor: 'rgba(56, 189, 248, 0.3)',
    gridRipple: 'rgba(244, 63, 94, 0.55)',
    portalOuterGlow: 'rgba(236, 72, 153, 0.65)',
    portalRing1: '#38bdf8',
    portalRing2: '#ec4899',
    portalCore: '#ffffff',
    portalLabel: '#38bdf8',
    portalParticles: ['#38bdf8', '#ec4899', '#f59e0b', '#ffffff'],
    frameBorder: 'rgba(236, 72, 153, 0.65)',
    frameGlow: 'rgba(56, 189, 248, 0.45)',
    menuBgTint: 'rgba(236, 72, 153, 0.2)',
    buttonGrad: 'from-cyan-400 via-fuchsia-500 to-amber-400 hover:opacity-90',
  },
};

/**
 * Determines whether an off-screen probe has reached Keplerian escape velocity
 * relative to the system's celestial bodies and is moving outbound (will never return).
 * Preserves gravitationally bound (E < 0) out-of-frame elliptical orbits!
 */
export function hasReachedEscapeVelocity(
  probePos,
  probeVel,
  planets,
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
  minOffscreenMargin = ESCAPE_CHECK_OFFSCREEN_MARGIN,
  G = DEFAULT_G
) {
  if (!probePos || !probeVel) return false;
  const speedSq = probeVel.x * probeVel.x + probeVel.y * probeVel.y;
  if (speedSq < 0.01) return false;

  const distOff = getOffscreenDistance(probePos, width, height);
  if (distOff <= minOffscreenMargin) return false;

  // Specific kinetic energy K = 0.5 * v^2; attractive potential U = -G*M/r; repulsive U = +G*|M|/r
  let potential = 0;
  let massSum = 0;
  let comX = 0;
  let comY = 0;

  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const dx = probePos.x - p.x;
    const dy = probePos.y - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy + SOFTENING_SQ);
    const m = Math.abs(p.mass);
    if (p.repulsive) {
      potential += (G * m) / dist;
    } else {
      potential -= (G * m) / dist;
      massSum += m;
      comX += p.x * m;
      comY += p.y * m;
    }
  }

  const specificEnergy = 0.5 * speedSq + potential;
  if (specificEnergy < 0) {
    // Gravitationally bound (elliptical orbit) — let it swing back into frame!
    return false;
  }

  // Confirm probe is moving outbound away from the attractive center-of-mass (or viewport center)
  const refX = massSum > 0 ? comX / massSum : width / 2;
  const refY = massSum > 0 ? comY / massSum : height / 2;
  const radialDot = (probePos.x - refX) * probeVel.x + (probePos.y - refY) * probeVel.y;

  return radialDot > 0;
}

/**
 * Checks for collision with planets, target beacon, escape velocity, or outer boundary.
 */
export function checkCollisions(
  probePos,
  probeRadius,
  planets,
  target,
  bounds = DEFAULT_PHYSICS_BOUNDS,
  probeVel = { x: 0, y: 0 }
) {
  // Check target portal beacon
  if (target) {
    const dx = probePos.x - target.x;
    const dy = probePos.y - target.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= target.radius + probeRadius) {
      return { type: 'success', target, dist };
    }
  }

  // Check planets / celestial bodies
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const dx = probePos.x - p.x;
    const dy = probePos.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= p.radius + probeRadius * 0.7) {
      return { type: 'planet', planet: p, dist };
    }
  }

  // Discard off-screen probes that have genuinely reached Keplerian escape velocity
  if (
    probeVel &&
    (probeVel.x !== 0 || probeVel.y !== 0) &&
    hasReachedEscapeVelocity(probePos, probeVel, planets)
  ) {
    return { type: 'lost', reason: 'escape_velocity' };
  }

  // Reasonable outer boundary in ALL 4 directions (allows generous out-of-frame orbits, prevents infinite drift)
  if (
    probePos.x < bounds.minX ||
    probePos.x > bounds.maxX ||
    probePos.y < bounds.minY ||
    probePos.y > bounds.maxY
  ) {
    return { type: 'lost', reason: 'out_of_bounds' };
  }

  return null;
}

/**
 * Advances the probe's state by one physics tick (Euler-Cromer integration).
 * Supports optional celestial mechanics: bonusStars and bidirectional wormholes.
 */
export function stepPhysics(
  probe,
  planets,
  target,
  dt = 1.0,
  bounds = DEFAULT_PHYSICS_BOUNDS,
  mechanics = null
) {
  if (probe.status !== 'in_flight') return probe;

  const { ax, ay } = calculateTotalAcceleration(probe.pos, planets);
  const nextVx = probe.vel.x + ax * dt;
  const nextVy = probe.vel.y + ay * dt;
  let nextX = probe.pos.x + nextVx * dt;
  let nextY = probe.pos.y + nextVy * dt;

  // Wormhole traversal (bidirectional, preserves velocity vector with brief cooldown)
  let wormholeCooldown = Math.max(0, (probe.wormholeCooldown || 0) - 1);
  let newWarp = null;
  const wormholes = mechanics?.wormholes || [];
  if (wormholeCooldown === 0 && wormholes.length > 0) {
    for (let i = 0; i < wormholes.length; i++) {
      const wh = wormholes[i];
      if (!wh?.entry || !wh?.exit) continue;
      const dEntry = Math.hypot(nextX - wh.entry.x, nextY - wh.entry.y);
      const dExit = Math.hypot(nextX - wh.exit.x, nextY - wh.exit.y);
      const entryR = (wh.entry.radius || 16) + (probe.radius || 5) * 0.6;
      const exitR = (wh.exit.radius || 16) + (probe.radius || 5) * 0.6;

      if (dEntry <= entryR || dExit <= exitR) {
        const from = dEntry <= entryR ? wh.entry : wh.exit;
        const to = dEntry <= entryR ? wh.exit : wh.entry;
        const speed = Math.hypot(nextVx, nextVy) || 1;
        const offset = (to.radius || 16) + 4;
        nextX = to.x + (nextVx / speed) * offset;
        nextY = to.y + (nextVy / speed) * offset;
        wormholeCooldown = 20;
        newWarp = {
          wormholeId: wh.id || `wh-${i}`,
          from: { x: from.x, y: from.y },
          to: { x: to.x, y: to.y },
          color: wh.color || '#c084fc',
        };
        break;
      }
    }
  }

  const nextPos = { x: nextX, y: nextY };
  const collision = checkCollisions(nextPos, probe.radius || 4, planets, target, bounds, { x: nextVx, y: nextVy });

  // Bonus Data Star collection
  const collectedStars = new Set(probe.collectedStars || []);
  const newStars = [];
  const bonusStars = mechanics?.bonusStars || [];
  for (let i = 0; i < bonusStars.length; i++) {
    const star = bonusStars[i];
    const starId = star.id || `star-${i}`;
    if (collectedStars.has(starId)) continue;
    const dist = Math.hypot(nextPos.x - star.x, nextPos.y - star.y);
    if (dist <= (star.radius || 11) + (probe.radius || 5) + 4) {
      collectedStars.add(starId);
      newStars.push({ id: starId, x: star.x, y: star.y, bonus: star.bonus || 500 });
    }
  }

  // Track full orbits completed around celestial bodies during this flight
  const slingshotPlanets = new Set(probe.slingshotPlanets || []);
  const orbitTracking = probe.orbitTracking ? { ...probe.orbitTracking } : {};
  const newAssists = [];

  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    if (p.repulsive) continue; // Cannot orbit a repulsor
    const pKey = p.name || `planet-${i}`;
    const dx = nextPos.x - p.x;
    const dy = nextPos.y - p.y;
    const dist = Math.hypot(dx, dy);
    const currentAngle = Math.atan2(dy, dx);

    const prevTrack = orbitTracking[pKey];
    if (!prevTrack || newWarp) {
      orbitTracking[pKey] = {
        lastAngle: currentAngle,
        accumulatedAngle: prevTrack?.accumulatedAngle || 0,
        completed: Boolean(prevTrack?.completed),
        minDist: prevTrack ? Math.min(prevTrack.minDist, dist) : dist,
      };
    } else if (!prevTrack.completed) {
      let dAngle = currentAngle - prevTrack.lastAngle;
      while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
      while (dAngle < -Math.PI) dAngle += 2 * Math.PI;

      const nextAccum = prevTrack.accumulatedAngle + dAngle;
      const nextMinDist = Math.min(prevTrack.minDist, dist);

      // A full orbit requires sweeping 360 degrees (2*PI rad) while staying within
      // the celestial body's gravitational sphere of influence.
      const isFullOrbit =
        Math.abs(nextAccum) >= 2 * Math.PI &&
        nextMinDist <= Math.max(p.radius * 4.0, 150);

      if (isFullOrbit) {
        orbitTracking[pKey] = {
          lastAngle: currentAngle,
          accumulatedAngle: nextAccum,
          completed: true,
          minDist: nextMinDist,
        };
        slingshotPlanets.add(pKey);
        const midX = (nextPos.x + p.x) / 2;
        const midY = (nextPos.y + p.y) / 2;
        newAssists.push({
          planetName: p.name || `Planet ${i + 1}`,
          x: midX,
          y: midY,
          probeX: nextPos.x,
          probeY: nextPos.y,
          planetX: p.x,
          planetY: p.y,
        });
      } else {
        orbitTracking[pKey] = {
          lastAngle: currentAngle,
          accumulatedAngle: nextAccum,
          completed: false,
          minDist: nextMinDist,
        };
      }
    }
  }

  // Maintain recent trail history (max 110 points; insert gap marker on wormhole jump)
  const newTrail = newWarp
    ? [...probe.trail, { ...newWarp.from }, { gap: true }, { ...nextPos }]
    : [...probe.trail, { ...nextPos }];
  while (newTrail.length > 110) {
    newTrail.shift();
  }

  let status = 'in_flight';
  if (collision) {
    if (collision.type === 'success') {
      status = 'success';
    } else if (collision.type === 'planet') {
      status = 'crashed';
    } else if (collision.type === 'lost') {
      status = 'lost';
    }
  }

  return {
    ...probe,
    pos: nextPos,
    vel: { x: nextVx, y: nextVy },
    trail: newTrail,
    slingshotPlanets: Array.from(slingshotPlanets),
    collectedStars: Array.from(collectedStars),
    orbitTracking,
    newAssists,
    newStars,
    newWarp,
    wormholeCooldown,
    status,
    collision,
  };
}

/**
 * Predictive trajectory calculation: forward-simulates a limited departure arc
 * capped by total distance so fast probes do not display the full flight path to the target.
 */
export function calculateTrajectory(
  launcherPos,
  initialVel,
  planets,
  target,
  maxSteps = 30,
  dt = 1.0,
  maxArcDistance = 75,
  mechanics = null
) {
  const points = [{ x: launcherPos.x, y: launcherPos.y }];
  let simPos = { x: launcherPos.x, y: launcherPos.y };
  let simVel = { x: initialVel.x, y: initialVel.y };
  let collisionResult = null;
  let totalDistance = 0;
  let whCooldown = 0;
  const wormholes = mechanics?.wormholes || [];

  for (let step = 0; step < maxSteps; step++) {
    const prevX = simPos.x;
    const prevY = simPos.y;

    const { ax, ay } = calculateTotalAcceleration(simPos, planets);
    simVel.x += ax * dt;
    simVel.y += ay * dt;
    simPos.x += simVel.x * dt;
    simPos.y += simVel.y * dt;

    whCooldown = Math.max(0, whCooldown - 1);
    let jumped = false;
    if (whCooldown === 0 && wormholes.length > 0) {
      for (let i = 0; i < wormholes.length; i++) {
        const wh = wormholes[i];
        if (!wh?.entry || !wh?.exit) continue;
        const dEntry = Math.hypot(simPos.x - wh.entry.x, simPos.y - wh.entry.y);
        const dExit = Math.hypot(simPos.x - wh.exit.x, simPos.y - wh.exit.y);
        const r = (wh.entry.radius || 16) + 3;
        if (dEntry <= r || dExit <= r) {
          const to = dEntry <= r ? wh.exit : wh.entry;
          const speed = Math.hypot(simVel.x, simVel.y) || 1;
          simPos.x = to.x + (simVel.x / speed) * ((to.radius || 16) + 4);
          simPos.y = to.y + (simVel.y / speed) * ((to.radius || 16) + 4);
          whCooldown = 20;
          jumped = true;
          break;
        }
      }
    }

    const stepDist = jumped ? 12 : Math.hypot(simPos.x - prevX, simPos.y - prevY);
    totalDistance += stepDist;

    if (totalDistance > maxArcDistance) {
      if (!jumped) {
        const excess = totalDistance - maxArcDistance;
        const ratio = Math.max(0, (stepDist - excess) / (stepDist || 1));
        points.push({
          x: prevX + (simPos.x - prevX) * ratio,
          y: prevY + (simPos.y - prevY) * ratio,
        });
      }
      break;
    }

    points.push({ x: simPos.x, y: simPos.y });

    // Check collision along predictive line (only planets, do not reveal target beacon hit)
    const hit = checkCollisions(simPos, 3, planets, null);
    if (hit) {
      collisionResult = { ...hit, step, point: { ...simPos } };
      break;
    }
  }

  return {
    points,
    collision: collisionResult,
  };
}

/**
 * Calculates initial launch velocity from touch/drag pullback vector.
 * Pulling back imparts forward thrust in opposite direction.
 * Works both when anchorPos is the launcher OR an arbitrary touch-down origin (drag-anywhere).
 */
export function calculateLaunchVelocity(anchorPos, dragPos, maxRadius = MAX_DRAG_RADIUS, speedFactor = LAUNCH_SPEED_FACTOR) {
  const pullX = anchorPos.x - dragPos.x;
  const pullY = anchorPos.y - dragPos.y;
  const distance = Math.hypot(pullX, pullY);

  if (distance < 4) {
    return { vx: 0, vy: 0, power: 0, powerPct: 0, pullDist: 0, angle: 0, angleDeg: 0, active: false };
  }

  const clampedDist = Math.min(distance, maxRadius);
  const ratio = clampedDist / distance;
  const effectivePullX = pullX * ratio;
  const effectivePullY = pullY * ratio;
  const angle = Math.atan2(effectivePullY, effectivePullX);
  const power = clampedDist / maxRadius;
  const angleDeg = Math.round(((Math.atan2(-effectivePullY, effectivePullX) * 180) / Math.PI + 360) % 360);

  return {
    vx: effectivePullX * speedFactor,
    vy: effectivePullY * speedFactor,
    power, // 0.0 to 1.0
    powerPct: Math.round(power * 100),
    pullDist: clampedDist,
    angle,
    angleDeg,
    active: true,
  };
}

/**
 * Computes distance outside the visible canvas [0, width] x [0, height].
 */
export function getOffscreenDistance(pos, width = CANVAS_WIDTH, height = CANVAS_HEIGHT) {
  if (!pos) return 0;
  let dxOff = 0;
  if (pos.x < 0) dxOff = -pos.x;
  else if (pos.x > width) dxOff = pos.x - width;

  let dyOff = 0;
  if (pos.y < 0) dyOff = -pos.y;
  else if (pos.y > height) dyOff = pos.y - height;

  return Math.hypot(dxOff, dyOff);
}

/**
 * Determines whether an off-screen probe is on a substantial outbound trajectory
 * (i.e., past the off-screen indicator margin and will NOT dip right back into view).
 * Used to glow the Reset Probe button promptly without force-killing wide orbits.
 */
export function isSubstantiallyEscaping(
  probe,
  planets,
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
  lookaheadTicks = 135
) {
  if (!probe || probe.status !== 'in_flight') return false;

  const distOff = getOffscreenDistance(probe.pos, width, height);
  // Wait until the probe crosses the exact same off-screen margin as the off-screen indicator
  if (distOff <= OFFSCREEN_INDICATOR_MARGIN) {
    return false;
  }

  // Forward-simulate a short horizon to confirm the probe won't quickly dip back inside the viewport
  let simX = probe.pos.x;
  let simY = probe.pos.y;
  let simVx = probe.vel.x;
  let simVy = probe.vel.y;
  let maxDistOff = distOff;

  for (let step = 0; step < lookaheadTicks; step++) {
    const { ax, ay } = calculateTotalAcceleration({ x: simX, y: simY }, planets);
    simVx += ax;
    simVy += ay;
    simX += simVx;
    simY += simVy;

    // If it re-enters (or nearly re-enters) the visible playfield, it's dipping back in — don't glow reset
    if (simX >= -4 && simX <= width + 4 && simY >= -4 && simY <= height + 4) {
      return false;
    }

    const d = getOffscreenDistance({ x: simX, y: simY }, width, height);
    if (d > maxDistOff) maxDistOff = d;

    // Early confirm if it's already rocketing far away into deep space
    if (d > 240) {
      return true;
    }
  }

  // Still off-screen after the full lookahead and moving/staying substantially outside
  const finalDistOff = getOffscreenDistance({ x: simX, y: simY }, width, height);
  return finalDistOff > OFFSCREEN_INDICATOR_MARGIN * 1.5 || maxDistOff > 90;
}

/**
 * Computes spacetime warp displacement at a grid vertex (gx, gy).
 * Warp severity scales directly with planet mass (inward pinch for gravity wells,
 * outward bulge for anti-gravity Repulsor cores) so players can read pull/push strength visually.
 */
function warpGridPoint(gx, gy, planets) {
  let dxTot = 0;
  let dyTot = 0;

  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const dx = p.x - gx;
    const dy = p.y - gy;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);
    if (dist < 1) continue;

    const massStrength = Math.abs(p.mass) / 2800; // ~0.5 light moon, ~1.0 medium planet, ~1.7-2.0 magnetar/singularity
    const radiusScale = 56 * Math.max(0.65, Math.sqrt(massStrength));
    const falloff = 1 / (1 + distSq / (radiusScale * radiusScale));
    const ux = dx / dist;
    const uy = dy / dist;

    if (p.repulsive) {
      const pushMag = Math.min(18, 11.5 * Math.pow(massStrength, 1.15) * falloff);
      dxTot -= ux * pushMag;
      dyTot -= uy * pushMag;
    } else {
      const rawPull = 10.5 * Math.pow(massStrength, 1.2) * falloff;
      const pullMag = Math.min(dist * 0.45, rawPull);
      dxTot += ux * pullMag;
      dyTot += uy * pullMag;
    }
  }

  return { x: gx + dxTot, y: gy + dyTot };
}

/**
 * Canvas Renderer: Spacetime Gravitational Curvature Grid
 * Smoothly subdivided grid lines whose warp severity reflects gravitational pull / repulsion push strength.
 */
export function renderGravitationalGrid(ctx, width, height, planets, time = 0, theme = null) {
  const spacing = 32;
  const sampleStep = 12; // Fine sampling along each line for smooth curved funnels & repulsor domes
  const rows = Math.ceil(height / spacing);
  const cols = Math.ceil(width / spacing);

  ctx.save();
  ctx.strokeStyle = theme?.gridColor || 'rgba(56, 189, 248, 0.24)';
  ctx.lineWidth = 1.0;

  // Horizontal warped grid lines
  for (let r = 0; r <= rows; r++) {
    const gy = r * spacing;
    ctx.beginPath();
    for (let gx = 0; gx <= width + sampleStep; gx += sampleStep) {
      const clampedX = Math.min(width, gx);
      const pt = warpGridPoint(clampedX, gy, planets);
      if (gx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
      if (clampedX === width) break;
    }
    ctx.stroke();
  }

  // Vertical warped grid lines
  for (let c = 0; c <= cols; c++) {
    const gx = c * spacing;
    ctx.beginPath();
    for (let gy = 0; gy <= height + sampleStep; gy += sampleStep) {
      const clampedY = Math.min(height, gy);
      const pt = warpGridPoint(gx, clampedY, planets);
      if (gy === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
      if (clampedY === height) break;
    }
    ctx.stroke();
  }

  // Concentric gravity ripple pulses around planets (speed/reach subtle tint for repulsors vs attractors)
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const massScale = Math.max(0.7, Math.min(1.5, Math.abs(p.mass) / 3000));
    const maxSpread = 28 * massScale;
    const rippleRadius = p.radius + 12 + ((time * 0.03 + i * 15) % maxSpread);
    const alpha = Math.max(0, 0.42 - (rippleRadius - p.radius) / (maxSpread + 18));

    ctx.beginPath();
    ctx.arc(p.x, p.y, rippleRadius, 0, Math.PI * 2);
    const rippleBase = p.repulsive
      ? 'rgba(251, 146, 60, 0.55)'
      : theme?.gridRipple || (p.glowColor ? p.glowColor.replace('1)', '0.5') : 'rgba(147, 197, 253, 0.5)');
    ctx.strokeStyle = rippleBase.replace(/[\d\.]+\)$/, `${alpha})`);
    ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

/**
 * Canvas Renderer: Celestial Bodies
 */
export function renderPlanets(ctx, planets, time = 0) {
  ctx.save();

  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];

    // Atmospheric Outer Glow
    const glowRad = p.radius * 2.2;
    const glowGrad = ctx.createRadialGradient(p.x, p.y, p.radius * 0.8, p.x, p.y, glowRad);
    const glowBase = p.glowColor || 'rgba(56, 189, 248, 0.4)';
    glowGrad.addColorStop(0, glowBase);
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, glowRad, 0, Math.PI * 2);
    ctx.fill();

    // Planet Planetary Ring (if defined)
    if (p.hasRing) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-0.35);
      ctx.scale(1.0, 0.32);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.8, 0, Math.PI * 2);
      ctx.strokeStyle = p.ringColor || 'rgba(216, 180, 254, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    // Planet Body Sphere
    const bodyGrad = ctx.createRadialGradient(
      p.x - p.radius * 0.3,
      p.y - p.radius * 0.3,
      p.radius * 0.1,
      p.x,
      p.y,
      p.radius
    );
    bodyGrad.addColorStop(0, p.lightColor || '#ffffff');
    bodyGrad.addColorStop(0.5, p.color || '#38bdf8');
    bodyGrad.addColorStop(1, p.darkColor || '#0c4a6e');

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Subtle edge rim light
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = p.rimColor || 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();

    // Distinct outward repulsion pulse ring ONLY for anti-gravity Repulsor cores
    if (p.repulsive) {
      const repPulse = ((time * 0.6) % 24) / 24;
      const repR = p.radius + 4 + repPulse * 24;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, repR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 146, 60, ${Math.max(0, 0.7 - repPulse * 0.7)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Clean minus/repel glyph inside core
      ctx.strokeStyle = '#fff7ed';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y);
      ctx.lineTo(p.x + 5, p.y);
      ctx.stroke();
      ctx.restore();
    }

    // Celestial Body Name Label
    if (p.name) {
      ctx.font = '600 9px monospace';
      ctx.fillStyle = p.repulsive ? 'rgba(253, 186, 116, 0.9)' : 'rgba(226, 232, 240, 0.75)';
      ctx.textAlign = 'center';
      ctx.fillText(
        p.repulsive ? `${p.name.toUpperCase()} [REPEL]` : p.name.toUpperCase(),
        p.x,
        p.y + p.radius + 12
      );
    }
  }

  ctx.restore();
}

/**
 * Canvas Renderer: Optional Bonus Data Stars (+500 pts risk-reward)
 */
export function renderBonusStars(ctx, bonusStars, collectedStarIds = [], time = 0) {
  if (!bonusStars || bonusStars.length === 0) return;
  const collectedSet = new Set(collectedStarIds || []);

  ctx.save();
  for (let i = 0; i < bonusStars.length; i++) {
    const star = bonusStars[i];
    const starId = star.id || `star-${i}`;
    if (collectedSet.has(starId)) continue;

    const r = star.radius || 11;
    const pulse = 1 + Math.sin(time * 0.1 + i) * 0.14;
    const rot = time * 0.035;

    // Soft golden aura
    const glow = ctx.createRadialGradient(star.x, star.y, 1, star.x, star.y, r * 2.1);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(star.x, star.y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Rotating 4-point star diamond
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.rotate(rot);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    const outer = r * 0.85;
    const inner = r * 0.32;
    for (let k = 0; k < 8; k++) {
      const rad = k % 2 === 0 ? outer : inner;
      const a = (k * Math.PI) / 4;
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // "+500 PTS" indicator above the Data Star (distinct warm gold vs cyan orbit bonus)
    ctx.save();
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#fde047';
    const labelY = star.y < 64 ? star.y + r + 11 : star.y - r - 10;
    ctx.fillText(`+${star.bonus || 500} PTS`, star.x, labelY);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Canvas Renderer: Paired Bidirectional Wormholes
 */
export function renderWormholes(ctx, wormholes, time = 0) {
  if (!wormholes || wormholes.length === 0) return;
  ctx.save();

  for (let i = 0; i < wormholes.length; i++) {
    const wh = wormholes[i];
    if (!wh?.entry || !wh?.exit) continue;
    const color = wh.color || '#c084fc';
    const coreColor = '#f5d0fe';

    // Subtle dashed quantum tether connecting the pair
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wh.entry.x, wh.entry.y);
    ctx.lineTo(wh.exit.x, wh.exit.y);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.restore();

    const drawNode = (node, spinDir, label) => {
      const r = node.radius || 16;
      const glow = ctx.createRadialGradient(node.x, node.y, r * 0.2, node.x, node.y, r * 2.1);
      glow.addColorStop(0, 'rgba(192, 132, 252, 0.45)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Dark event core
      ctx.beginPath();
      ctx.arc(node.x, node.y, r * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();

      // Swirling outer ring
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.rotate(time * 0.06 * spinDir);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 4]);
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // Inner counter-spinning ring
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.rotate(-time * 0.08 * spinDir);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 7.5px monospace';
      ctx.fillStyle = coreColor;
      ctx.textAlign = 'center';
      ctx.fillText(label, node.x, node.y + r + 11);
    };

    drawNode(wh.entry, 1, 'WARP A');
    drawNode(wh.exit, -1, 'WARP B');
  }

  ctx.restore();
}

/**
 * Canvas Renderer: Target Portal Beacon
 */
export function renderTarget(ctx, target, time = 0, theme = null) {
  if (!target) return;
  ctx.save();

  const { x, y, radius } = target;
  const rot1 = (time * 0.04) % (Math.PI * 2);
  const rot2 = (-time * 0.03) % (Math.PI * 2);
  const pulse = Math.sin(time * 0.08) * 3;

  const ring1Color = theme?.portalRing1 || '#34d399';
  const ring2Color = theme?.portalRing2 || '#6ee7b7';
  const outerGlowBase = theme?.portalOuterGlow || 'rgba(52, 211, 153, 0.5)';
  const coreColor = theme?.portalCore || '#ecfdf5';
  const labelColor = theme?.portalLabel || ring2Color;

  // Outward Portal Glow
  const glow = ctx.createRadialGradient(x, y, radius * 0.5, x, y, radius * 2.5);
  glow.addColorStop(0, outerGlowBase);
  glow.addColorStop(0.6, outerGlowBase.replace(/[\d\.]+\)$/, '0.15)'));
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Spinning outer dashed ring
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot1);
  ctx.beginPath();
  ctx.arc(0, 0, radius + pulse, 0, Math.PI * 2);
  ctx.strokeStyle = ring1Color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.shadowColor = ring1Color;
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.restore();

  // Spinning inner ring
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot2);
  ctx.beginPath();
  ctx.arc(0, 0, (radius + pulse) * 0.65, 0, Math.PI * 2);
  ctx.strokeStyle = ring2Color;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.shadowColor = ring2Color;
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.restore();

  // Center beacon energy core
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = coreColor;
  ctx.shadowColor = ring2Color;
  ctx.shadowBlur = 14;
  ctx.fill();

  // Target Portal Label
  ctx.font = '700 8.5px monospace';
  ctx.fillStyle = labelColor;
  ctx.textAlign = 'center';
  ctx.shadowBlur = 0;
  ctx.fillText('PORTAL GATE', x, y + radius + 15);

  ctx.restore();
}

/**
 * Canvas Renderer: Launch Pad Base
 */
export function renderLauncherBase(ctx, launcherPos, isAiming = false, theme = null) {
  ctx.save();
  const { x, y } = launcherPos;
  const probeColor = theme?.probeColor || '#38bdf8';

  // Outer anchor ring
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.strokeStyle = isAiming ? probeColor : 'rgba(148, 163, 184, 0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash(isAiming ? [3, 3] : []);
  ctx.stroke();

  // Inner launch core
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = isAiming ? probeColor : '#64748b';
  ctx.fill();

  // Launch pad crosshair notches
  ctx.strokeStyle = isAiming ? probeColor : '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * 11, y + Math.sin(angle) * 11);
    ctx.lineTo(x + Math.cos(angle) * 16, y + Math.sin(angle) * 16);
    ctx.stroke();
  }

  ctx.font = '600 8px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText('LAUNCH PAD', x, y + 26);

  ctx.restore();
}

/**
 * Canvas Renderer: Probe, Thruster Flame, and Neon Trail
 */
export function renderProbe(ctx, probe, time = 0, theme = null) {
  if (!probe) return;
  const probeColor = theme?.probeColor || '#38bdf8';
  const probeCore = theme?.probeCore || '#e0f2fe';
  const shadowColor = theme?.shadowColor || '#0ea5e9';

  ctx.save();

  // 1. Neon Orbit Trail (respects { gap: true } markers across wormhole jumps)
  if (probe.trail && probe.trail.length > 1) {
    const strokeTrail = (strokeStyle, lineWidth, blur) => {
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i < probe.trail.length; i++) {
        const pt = probe.trail[i];
        if (!pt || pt.gap) {
          drawing = false;
          continue;
        }
        if (!drawing) {
          ctx.moveTo(pt.x, pt.y);
          drawing = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = blur;
      ctx.stroke();
    };

    strokeTrail(probeColor, 2.5, 10);
    strokeTrail(probeCore, 1, 0);
  }

  // 2. Probe Body & Thruster Flame
  const { x, y } = probe.pos;
  const speed = Math.hypot(probe.vel.x, probe.vel.y);
  const angle = Math.atan2(probe.vel.y, probe.vel.x);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Thruster Flame (when moving in flight)
  if (probe.status === 'in_flight' && speed > 0.3) {
    const flameLen = 8 + Math.min(speed * 3.5, 20) + Math.sin(time * 0.5) * 3;
    const flameGrad = ctx.createLinearGradient(0, 0, -flameLen, 0);
    flameGrad.addColorStop(0, '#ffffff');
    flameGrad.addColorStop(0.3, probeColor);
    flameGrad.addColorStop(0.8, '#f43f5e');
    flameGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');

    ctx.beginPath();
    ctx.moveTo(-4, -2.5);
    ctx.lineTo(-flameLen, 0);
    ctx.lineTo(-4, 2.5);
    ctx.closePath();
    ctx.fillStyle = flameGrad;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 12;
    ctx.fill();
  }

  // Micro-Probe Ship Body
  ctx.shadowColor = probeColor;
  ctx.shadowBlur = 8;

  // Solar Wings
  ctx.fillStyle = shadowColor;
  ctx.fillRect(-2, -7, 4, 14);

  // Hull Capsule
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Cockpit/Sensor Glow
  ctx.beginPath();
  ctx.arc(2, 0, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = probeColor;
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

/**
 * Canvas Renderer: Previous Shot Ghost Trail & Aim Reference
 * Renders a subtle reference of the last attempted shot on the current mission
 * so players can make precise micro-adjustments instead of guessing from memory.
 */
export function renderGhostShot(ctx, launcherPos, lastShot, theme = null) {
  if (!launcherPos || !lastShot) return;
  const accent = theme?.probeColor || '#38bdf8';

  ctx.save();

  // 1. Faint dashed ghost trail from previous probe flight (supports wormhole gaps)
  if (lastShot.trail && lastShot.trail.length > 2) {
    ctx.beginPath();
    let drawing = false;
    let endPt = null;
    for (let i = 0; i < lastShot.trail.length; i++) {
      const pt = lastShot.trail[i];
      if (!pt || pt.gap) {
        drawing = false;
        continue;
      }
      endPt = pt;
      if (!drawing) {
        ctx.moveTo(pt.x, pt.y);
        drawing = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.setLineDash([]);

    // Small fade dot at last crash/end point if inside canvas
    if (
      endPt &&
      endPt.x >= 0 &&
      endPt.x <= CANVAS_WIDTH &&
      endPt.y >= 0 &&
      endPt.y <= CANVAS_HEIGHT
    ) {
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.fill();
    }
  }

  // 2. Subtle ghost aim direction needle at the launcher
  if (typeof lastShot.angle === 'number' && lastShot.pullDist > 4) {
    const len = Math.min(lastShot.pullDist * 0.45, 34);
    const gx = launcherPos.x + Math.cos(lastShot.angle) * len;
    const gy = launcherPos.y + Math.sin(lastShot.angle) * len;

    ctx.beginPath();
    ctx.moveTo(launcherPos.x, launcherPos.y);
    ctx.lineTo(gx, gy);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(gx, gy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Canvas Renderer: Slingshot Aim Arc, Pull Band, Telemetry Readout, and Trajectory Prediction
 * Supports both direct-on-pad drag and relative drag-anywhere ergonomics.
 */
export function renderSlingshotAim(
  ctx,
  launcherPos,
  dragPos,
  trajectory,
  launchVel,
  theme = null,
  dragOrigin = null,
  isTelemetryScan = false
) {
  if (!launcherPos || !dragPos) return;
  ctx.save();

  const probeColor = theme?.probeColor || '#38bdf8';
  const shadowColor = theme?.shadowColor || '#0ea5e9';
  const probeCore = theme?.probeCore || '#ffffff';

  const lx = launcherPos.x;
  const ly = launcherPos.y;

  // Compute virtual slingshot pocket anchored cleanly around the launch pad
  let px = dragPos.x;
  let py = dragPos.y;
  if (launchVel && launchVel.active) {
    px = lx - Math.cos(launchVel.angle) * launchVel.pullDist;
    py = ly - Math.sin(launchVel.angle) * launchVel.pullDist;
  } else {
    px = lx;
    py = ly;
  }

  // Optional subtle touch-origin tether when dragging away from the launch pad
  if (dragOrigin) {
    const originDistFromLauncher = Math.hypot(dragOrigin.x - lx, dragOrigin.y - ly);
    if (originDistFromLauncher > 36) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(dragOrigin.x, dragOrigin.y, 12, 0, Math.PI * 2);
      ctx.strokeStyle = probeColor;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(dragOrigin.x, dragOrigin.y);
      ctx.lineTo(dragPos.x, dragPos.y);
      ctx.strokeStyle = probeColor;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(dragPos.x, dragPos.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = probeColor;
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.restore();
    }
  }

  // 1. Elastic Slingshot Pull Band (anchored on launcher)
  ctx.beginPath();
  ctx.moveTo(lx - 10, ly);
  ctx.lineTo(px, py);
  ctx.lineTo(lx + 10, ly);
  ctx.strokeStyle = probeColor;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 8;
  ctx.stroke();

  // Probe in slingshot pocket
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fillStyle = probeCore;
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 10;
  ctx.fill();

  // 2. Thrust Direction Arrow & Aim Telemetry Pill
  if (launchVel && launchVel.active) {
    const arrowLen = Math.min(launchVel.pullDist * 0.45, 28);
    const arrowX = lx + Math.cos(launchVel.angle) * arrowLen;
    const arrowY = ly + Math.sin(launchVel.angle) * arrowLen;

    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(arrowX, arrowY);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.stroke();

    // Arrowhead
    const aAngle = launchVel.angle;
    ctx.beginPath();
    ctx.moveTo(arrowX, arrowY);
    ctx.lineTo(
      arrowX - Math.cos(aAngle - 0.5) * 7,
      arrowY - Math.sin(aAngle - 0.5) * 7
    );
    ctx.lineTo(
      arrowX - Math.cos(aAngle + 0.5) * 7,
      arrowY - Math.sin(aAngle + 0.5) * 7
    );
    ctx.closePath();
    ctx.fillStyle = '#34d399';
    ctx.fill();

    // Crisp Angle & Power Telemetry Pill (flips opposite the pull band so it never overlaps the elastic tether)
    const labelText = isTelemetryScan
      ? `SCAN • ${launchVel.powerPct ?? Math.round(launchVel.power * 100)}% • ${launchVel.angleDeg ?? 0}°`
      : `${launchVel.powerPct ?? Math.round(launchVel.power * 100)}% • ${launchVel.angleDeg ?? 0}°`;
    const badgeW = isTelemetryScan ? 112 : 76;
    const badgeH = 18;
    const badgeX = Math.max(badgeW / 2 + 8, Math.min(CANVAS_WIDTH - badgeW / 2 - 8, lx));
    const pullingDown = py >= ly;
    const rawBadgeY = pullingDown ? ly - 32 : ly + 38;
    const badgeY = Math.max(46, Math.min(CANVAS_HEIGHT - 16, rawBadgeY));

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = isTelemetryScan ? 'rgba(24, 18, 6, 0.92)' : 'rgba(7, 9, 14, 0.85)';
    ctx.strokeStyle = isTelemetryScan ? '#fbbf24' : probeColor;
    ctx.globalAlpha = 0.94;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(badgeX - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH, 6);
    } else {
      ctx.rect(badgeX - badgeW / 2, badgeY - badgeH / 2, badgeW, badgeH);
    }
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = isTelemetryScan ? '#fde68a' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, badgeX, badgeY + 0.5);
    ctx.restore();
  }

  // 3. Predictive Orbital Trajectory Arc (Standard or Extended 2.5x Golden Telemetry Scan)
  if (trajectory && trajectory.points && trajectory.points.length > 1) {
    const pts = trajectory.points;
    const hasCollision = trajectory.collision;
    const dotRadius = isTelemetryScan ? 2.4 : 2.2;
    const arcColor = isTelemetryScan ? '#fbbf24' : probeColor;
    const arcShadow = isTelemetryScan ? '#f59e0b' : shadowColor;

    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      const progress = i / pts.length;
      const alpha = Math.max(0.18, 0.95 - progress * 0.68);

      ctx.beginPath();
      ctx.arc(p.x, p.y, dotRadius, 0, Math.PI * 2);

      if (hasCollision && hasCollision.type === 'planet' && i >= pts.length - 2) {
        ctx.fillStyle = `rgba(244, 63, 94, ${alpha})`;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 8;
      } else {
        ctx.fillStyle = arcColor;
        ctx.globalAlpha = alpha;
        ctx.shadowColor = arcShadow;
        ctx.shadowBlur = isTelemetryScan ? 6 : 4;
      }
      ctx.fill();
      ctx.globalAlpha = 1.0;
    }

    // Impact marker if predicted to crash into a planet
    if (hasCollision && hasCollision.type === 'planet' && hasCollision.point) {
      const hp = hasCollision.point;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

/**
 * Smash Bros-style Off-Screen Edge Indicator
 * Projects an indicator bubble on the canvas boundary pointing to off-screen probe.
 * Includes a margin before showing and smooth fade-in/out on approach.
 */
export function renderOffscreenIndicator(ctx, probePos, width = 400, height = 480, theme = null) {
  if (!probePos) return;

  // Calculate distance outside canvas viewport boundaries [0, width] x [0, height]
  const distOffscreen = getOffscreenDistance(probePos, width, height);

  // Margin before indicator begins appearing: let the probe go a bit offscreen first
  const MARGIN_BEFORE_SHOW = OFFSCREEN_INDICATOR_MARGIN;
  const FADE_DISTANCE = 42; // Fully opaque by 18 + 42 = 60px offscreen

  if (distOffscreen <= MARGIN_BEFORE_SHOW) {
    return;
  }

  // Smoothly fade in as it moves further away, and fade back out on approach as the probe gets near
  const alpha = Math.min(1.0, (distOffscreen - MARGIN_BEFORE_SHOW) / FADE_DISTANCE);

  const padding = 22;
  const cx = width / 2;
  const cy = height / 2;
  const dx = probePos.x - cx;
  const dy = probePos.y - cy;
  const angle = Math.atan2(dy, dx);
  const distance = Math.hypot(dx, dy);

  const minX = padding;
  const maxX = width - padding;
  const minY = padding;
  const maxY = height - padding;

  let ix = cx;
  let iy = cy;

  // Intersect ray from (cx, cy) along (dx, dy) with the inner boundary box
  let tMin = Infinity;
  if (dx > 0) {
    const t = (maxX - cx) / dx;
    const y = cy + t * dy;
    if (y >= minY - 1 && y <= maxY + 1 && t < tMin) {
      tMin = t;
      ix = maxX;
      iy = Math.max(minY, Math.min(maxY, y));
    }
  } else if (dx < 0) {
    const t = (minX - cx) / dx;
    const y = cy + t * dy;
    if (y >= minY - 1 && y <= maxY + 1 && t < tMin) {
      tMin = t;
      ix = minX;
      iy = Math.max(minY, Math.min(maxY, y));
    }
  }
  if (dy > 0) {
    const t = (maxY - cy) / dy;
    const x = cx + t * dx;
    if (x >= minX - 1 && x <= maxX + 1 && t < tMin) {
      tMin = t;
      ix = Math.max(minX, Math.min(maxX, x));
      iy = maxY;
    }
  } else if (dy < 0) {
    const t = (minY - cy) / dy;
    const x = cx + t * dx;
    if (x >= minX - 1 && x <= maxX + 1 && t < tMin) {
      tMin = t;
      ix = Math.max(minX, Math.min(maxX, x));
      iy = minY;
    }
  }

  ix = Math.max(minX, Math.min(maxX, ix));
  iy = Math.max(minY, Math.min(maxY, iy));

  const probeColor = theme?.probeColor || '#38bdf8';
  const shadowColor = theme?.shadowColor || '#0ea5e9';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(ix, iy);

  // Outer glowing pulse ring
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6, 8, 16, 0.9)';
  ctx.strokeStyle = probeColor;
  ctx.lineWidth = 2;
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.stroke();

  // Mini directional chevron arrow pointing toward off-screen probe
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(4, -4);
  ctx.lineTo(5, 0);
  ctx.lineTo(4, 4);
  ctx.closePath();
  ctx.fillStyle = probeColor;
  ctx.fill();
  ctx.restore();

  // Inner mini probe dot
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Distance readout badge
  const distNumber = Math.round(Math.max(10, distance - 200));
  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = probeColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${distNumber}`, 0, 20);

  ctx.restore();
}

/**
 * Level 1 Tutorial Guide: animated pull-down prompt showing slingshot drag-anywhere launch
 */
export function renderTutorialGuide(ctx, launcherPos, time = 0, theme = null) {
  if (!launcherPos) return;
  const accentColor = theme?.probeColor || '#38bdf8';
  ctx.save();

  const pulse = Math.sin(time * 0.08) * 0.5 + 0.5;
  // Always pull downward to match slingshot pullback mechanics, clamping neatly inside canvas bottom
  const maxBottomY = CANVAS_HEIGHT - 14;
  const nearBottom = maxBottomY - launcherPos.y < 82;
  const startY = nearBottom
    ? Math.min(launcherPos.y + 10, maxBottomY - 22)
    : launcherPos.y + 18;
  const maxPull = nearBottom
    ? Math.min(40, Math.max(18, maxBottomY - startY))
    : 40;
  const minPull = nearBottom ? Math.min(18, maxPull * 0.45) : 20;
  const pullDist = minPull + pulse * (maxPull - minPull);
  const endY = startY + pullDist;

  // Dashed pullback line
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(launcherPos.x, startY);
  ctx.lineTo(launcherPos.x, endY);
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.4 + pulse * 0.4;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);

  // Animated reticle
  ctx.beginPath();
  ctx.arc(launcherPos.x, endY, 9, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.15 + pulse * 0.25;
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.8 + pulse * 0.2;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  // Downward directional chevron arrow
  ctx.beginPath();
  ctx.moveTo(launcherPos.x - 4, endY - 2);
  ctx.lineTo(launcherPos.x, endY + 3);
  ctx.lineTo(launcherPos.x + 4, endY - 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Floating text prompt (clamped cleanly inside canvas horizontally; placed above pad when near bottom)
  const textX = Math.max(92, Math.min(CANVAS_WIDTH - 92, launcherPos.x));
  const textY = nearBottom
    ? Math.max(54, launcherPos.y - 26)
    : Math.min(CANVAS_HEIGHT - 16, endY + 20);
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 5;
  ctx.fillText('DRAG ANYWHERE TO LAUNCH', textX, textY);

  ctx.restore();
}
