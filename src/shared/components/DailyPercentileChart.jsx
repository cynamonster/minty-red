import React, { useState, useEffect, useId, useMemo } from 'react';
import { Users } from 'lucide-react';
import { getTodayKey } from '../storage/playerStorage';

// Standard normal CDF approximation (Abramowitz & Stegun)
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const prob =
    d *
    t *
    (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

/**
 * Renders a Normal Distribution Bell Curve showing where the player's score
 * sits relative to today's players ("Better than X% of today's players").
 */
export function DailyPercentileChart({
  game,
  score = 0,
  maxScore = 5000,
  dateKey = null,
  isDaily = true,
  accentColor = '#38bdf8',
  externalStats = null,
  skipFetch = false,
  className = '',
}) {
  const gradId = useId().replace(/:/g, '');
  const resolvedDateKey = dateKey || getTodayKey();
  const [fetchedStats, setFetchedStats] = useState(null);

  useEffect(() => {
    if (!isDaily || skipFetch || !game || externalStats) return;
    let cancelled = false;
    const storageKey = `minty_daily_stat_posted_${game}_${resolvedDateKey}`;
    const alreadyPosted = (() => {
      try {
        return localStorage.getItem(storageKey) !== null;
      } catch {
        return false;
      }
    })();

    const url = `/api/daily-stats?game=${encodeURIComponent(game)}&date=${encodeURIComponent(resolvedDateKey)}&score=${encodeURIComponent(score)}&maxScore=${encodeURIComponent(maxScore)}`;
    const req = alreadyPosted
      ? fetch(url)
      : fetch('/api/daily-stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            game,
            dateKey: resolvedDateKey,
            score,
            maxScore,
          }),
        });

    req
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setFetchedStats(data);
        if (!alreadyPosted) {
          try {
            localStorage.setItem(storageKey, String(score));
          } catch {}
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [game, score, maxScore, resolvedDateKey, isDaily, skipFetch, externalStats]);

  const activeStats = externalStats || fetchedStats;

  const curve = useMemo(() => {
    const safeMax = Math.max(100, Number(maxScore) || 5000);
    const hasLive = Boolean(activeStats && activeStats.live && activeStats.count >= 2 && activeStats.avgScore != null);

    const mean = hasLive ? activeStats.avgScore : Math.round(safeMax * 0.56);
    const stdDev = hasLive && activeStats.stdDev && activeStats.stdDev > 0
      ? activeStats.stdDev
      : Math.max(1, Math.round(safeMax * 0.16));

    const rawZ = (score - mean) / stdDev;
    const zClamped = Math.max(-2.8, Math.min(2.8, rawZ));

    const percentile =
      hasLive && activeStats.percentile !== null && activeStats.percentile !== undefined
        ? activeStats.percentile
        : Math.max(1, Math.min(99, Math.round(normalCdf(rawZ) * 100)));

    // Build SVG bell curve coordinates over z in [-3, 3]
    const width = 280;
    const height = 74;
    const padX = 12;
    const padTop = 14;
    const padBottom = 14;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    const toX = (z) => padX + ((z + 3) / 6) * plotW;
    const gaussian = (z) => Math.exp(-0.5 * z * z);
    const toY = (z) => padTop + plotH * (1 - gaussian(z));

    const steps = 48;
    const fullPoints = [];
    const fillPoints = [];
    for (let i = 0; i <= steps; i++) {
      const z = -3 + (i / steps) * 6;
      const x = toX(z).toFixed(1);
      const y = toY(z).toFixed(1);
      fullPoints.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
      if (z <= zClamped) {
        fillPoints.push(`${fillPoints.length === 0 ? 'M' : 'L'}${x},${y}`);
      }
    }

    const userX = toX(zClamped);
    const userY = toY(zClamped);
    const meanX = toX(0);
    const baseY = padTop + plotH;

    if (fillPoints.length === 0) {
      fillPoints.push(`M${toX(-3).toFixed(1)},${baseY}`);
    } else {
      fillPoints.push(`L${userX.toFixed(1)},${userY.toFixed(1)}`);
    }
    const fillPath = `${fillPoints.join(' ')} L${userX.toFixed(1)},${baseY} L${toX(-3).toFixed(1)},${baseY} Z`;

    return {
      width,
      height,
      baseY,
      fullPath: fullPoints.join(' '),
      fillPath,
      userX,
      userY,
      meanX,
      mean,
      percentile,
      hasLive,
      count: activeStats?.count || 0,
    };
  }, [activeStats, score, maxScore]);

  if (!isDaily) return null;

  return (
    <div
      className={`w-full rounded-xl bg-slate-900/75 border border-slate-800/90 px-3 py-2.5 text-left ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-white">
          <Users className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
          <span>Better than {curve.percentile}% of today&apos;s players</span>
        </div>
        <span className="text-[9px] font-mono text-slate-400 shrink-0">
          {curve.hasLive ? `${curve.count.toLocaleString()} players` : 'Estimated curve'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${curve.width} ${curve.height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Normal distribution showing your score is better than ${curve.percentile}% of players`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* Baseline */}
        <line
          x1="12"
          y1={curve.baseY}
          x2={curve.width - 12}
          y2={curve.baseY}
          stroke="#334155"
          strokeWidth="1"
        />

        {/* Mean dashed line */}
        <line
          x1={curve.meanX}
          y1="14"
          x2={curve.meanX}
          y2={curve.baseY}
          stroke="#475569"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text
          x={curve.meanX}
          y={curve.baseY + 10}
          textAnchor="middle"
          fill="#64748b"
          fontSize="8"
          fontFamily="monospace"
        >
          Avg: {curve.mean.toLocaleString()}
        </text>

        {/* Shaded area up to user */}
        <path d={curve.fillPath} fill={`url(#${gradId})`} />

        {/* Bell curve stroke */}
        <path
          d={curve.fullPath}
          fill="none"
          stroke="#64748b"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* User marker line & dot */}
        <line
          x1={curve.userX}
          y1={curve.userY}
          x2={curve.userX}
          y2={curve.baseY}
          stroke={accentColor}
          strokeWidth="1.5"
        />
        <circle
          cx={curve.userX}
          cy={curve.userY}
          r="4"
          fill={accentColor}
          stroke="#0f172a"
          strokeWidth="1.5"
        />
        <text
          x={Math.max(24, Math.min(curve.width - 24, curve.userX))}
          y={Math.max(9, curve.userY - 6)}
          textAnchor="middle"
          fill={accentColor}
          fontSize="8.5"
          fontWeight="bold"
          fontFamily="monospace"
        >
          YOU
        </text>
      </svg>
    </div>
  );
}
