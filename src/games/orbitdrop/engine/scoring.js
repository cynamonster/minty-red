// Pure OrbitDrop scoring and rank evaluation helpers (zero DOM/React dependencies)

/**
 * Evaluates Infinite Mode rank based on BOTH depth (sectors cleared) AND precision
 * (average probes spent per cleared sector), so Cosmic Commander (SSS) cannot be
 * brute-forced purely by grinding high probe counts over long sessions.
 *
 * @param {number} sectorsCleared - Number of sectors successfully cleared in the run
 * @param {number} totalProbesUsed - Total probes launched during the run
 * @returns {{ title: string, color: string, badge: string, avgProbes: number | null, nextHint: string | null }}
 */
export function evaluateInfiniteRating(sectorsCleared = 0, totalProbesUsed = 0) {
  const cleared = Math.max(0, Math.floor(sectorsCleared));
  const probes = Math.max(cleared, Math.floor(totalProbesUsed));

  if (cleared === 0) {
    return {
      title: 'Space Debris',
      color: 'text-slate-500',
      badge: 'D',
      avgProbes: null,
      nextHint: 'Clear at least 1 sector to earn a flight rating',
    };
  }

  const avgProbes = probes / cleared;

  if (cleared >= 10 && avgProbes <= 1.5) {
    return {
      title: 'Cosmic Commander',
      color: 'text-amber-400',
      badge: 'SSS',
      avgProbes,
      nextHint: null,
    };
  }

  if ((cleared >= 6 && avgProbes <= 2.2) || (cleared >= 12 && avgProbes <= 2.5)) {
    return {
      title: 'Orbital Officer',
      color: 'text-sky-400',
      badge: 'S',
      avgProbes,
      nextHint: 'SSS requires 10+ sectors at ≤1.5 probes/sector',
    };
  }

  if ((cleared >= 4 && avgProbes <= 3.0) || (cleared >= 8 && avgProbes <= 3.5)) {
    return {
      title: 'Space Specialist',
      color: 'text-emerald-400',
      badge: 'A',
      avgProbes,
      nextHint: 'S requires 6+ sectors at ≤2.2 probes/sector',
    };
  }

  if ((cleared >= 2 && avgProbes <= 4.5) || (cleared >= 5 && avgProbes <= 5.0)) {
    return {
      title: 'Novice Navigator',
      color: 'text-cyan-400',
      badge: 'B',
      avgProbes,
      nextHint: 'A requires 4+ sectors at ≤3.0 probes/sector',
    };
  }

  return {
    title: 'Collision Cadet',
    color: 'text-slate-400',
    badge: 'C',
    avgProbes,
    nextHint: 'Tighten probe efficiency (≤4.5p/sector) to rank up',
  };
}
