// Generates a 1200x630 Flight Path Art Card PNG showing the player's actual winning orbital arcs.
import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../engine/physics.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

export function renderFlightPathCard({
  puzzleLabel = 'DAILY',
  score = 0,
  totalProbesUsed = 0,
  parProbes = 10,
  rankBadge = 'A',
  rankTitle = 'Space Specialist',
  streak = 0,
  missionHistory = [],
  theme = null,
  dailyStats = null,
}) {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const accent = theme?.probeColor || '#38bdf8';
  const shadow = theme?.shadowColor || '#0284c7';

  // Background gradient
  const bg = ctx.createRadialGradient(width * 0.5, 40, 20, width * 0.5, height * 0.5, 760);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#060810');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Header left: Brand & Puzzle Number
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`ORBITDROP ${puzzleLabel}`, 56, 86);

  ctx.fillStyle = accent;
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('MINTY.RED/ORBITDROP  //  FLIGHT TELEMETRY LOG', 56, 118);

  // Header right: Rank Badge Pill
  drawRoundRect(ctx, width - 310, 44, 254, 78, 18);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '900 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(rankBadge, width - 290, 94);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(rankTitle.toUpperCase().slice(0, 18), width - 216, 78);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText(`${score.toLocaleString()} PTS`, width - 216, 102);

  // 5 Mini Orbital Panels
  const panels = missionHistory.slice(0, 5);
  const panelCount = Math.max(1, panels.length);
  const gap = 18;
  const totalRowW = width - 112;
  const panelW = Math.floor((totalRowW - gap * (5 - 1)) / 5);
  const panelH = 266;
  const startX = 56;
  const startY = 152;

  for (let i = 0; i < Math.min(5, panelCount); i++) {
    const item = panels[i];
    const px = startX + i * (panelW + gap);
    const py = startY;

    // Panel backdrop
    drawRoundRect(ctx, px, py, panelW, panelH, 18);
    ctx.fillStyle = '#070b14';
    ctx.fill();
    ctx.strokeStyle = item?.bullseye ? 'rgba(251, 191, 36, 0.65)' : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Inner miniature orbital map area
    const mapPad = 12;
    const mapX = px + mapPad;
    const mapY = py + 30;
    const mapW = panelW - mapPad * 2;
    const mapH = 192;
    const scaleX = mapW / CANVAS_WIDTH;
    const scaleY = mapH / CANVAS_HEIGHT;

    // Subtle grid dots
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    for (let gx = 1; gx < 6; gx++) {
      for (let gy = 1; gy < 7; gy++) {
        ctx.fillRect(mapX + (mapW * gx) / 6, mapY + (mapH * gy) / 7, 1.5, 1.5);
      }
    }

    const snap = item?.snapshot;
    if (snap) {
      // Wormholes
      (snap.wormholes || []).forEach((wh) => {
        [wh.entry, wh.exit].forEach((node) => {
          ctx.beginPath();
          ctx.arc(mapX + node.x * scaleX, mapY + node.y * scaleY, 5, 0, Math.PI * 2);
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      });

      // Planets / Repulsors
      (snap.planets || []).forEach((p) => {
        const cx = mapX + p.x * scaleX;
        const cy = mapY + p.y * scaleY;
        const r = Math.max(4, p.radius * Math.min(scaleX, scaleY));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = p.color || '#38bdf8';
        ctx.fill();
        if (p.repulsive) {
          ctx.strokeStyle = '#fdba74';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });

      // Bonus stars
      (snap.bonusStars || []).forEach((star) => {
        ctx.beginPath();
        ctx.arc(mapX + star.x * scaleX, mapY + star.y * scaleY, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
      });

      // Winning neon orbital trail (respecting wormhole gaps)
      if (snap.trail && snap.trail.length > 1) {
        ctx.save();
        ctx.beginPath();
        let drawing = false;
        for (let t = 0; t < snap.trail.length; t++) {
          const pt = snap.trail[t];
          if (!pt || pt.gap) {
            drawing = false;
            continue;
          }
          const tx = mapX + Math.max(0, Math.min(CANVAS_WIDTH, pt.x)) * scaleX;
          const ty = mapY + Math.max(0, Math.min(CANVAS_HEIGHT, pt.y)) * scaleY;
          if (!drawing) {
            ctx.moveTo(tx, ty);
            drawing = true;
          } else {
            ctx.lineTo(tx, ty);
          }
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = shadow;
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.restore();
      }

      // Launcher & Target dots
      if (snap.launcher) {
        ctx.beginPath();
        ctx.arc(mapX + snap.launcher.x * scaleX, mapY + snap.launcher.y * scaleY, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
      }
      if (snap.target) {
        ctx.beginPath();
        ctx.arc(mapX + snap.target.x * scaleX, mapY + snap.target.y * scaleY, 6, 0, Math.PI * 2);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Panel top label
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`M${i + 1}`, px + 14, py + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = item?.bullseye ? '#fbbf24' : '#38bdf8';
    ctx.fillText(
      item?.attempts === 1 ? '★ ACE' : `${item?.attempts || 1} TRIES`,
      px + panelW - 14,
      py + 22
    );

    // Panel footer badges (star / orbit)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    const starBadge = item?.starBonus > 0 ? '★ STAR ' : '';
    const orbitBadge = item?.slingshotBonus > 0 ? '◎ ORBIT' : '';
    const footerLabel =
      (starBadge + orbitBadge).trim() || (item?.mission?.name || `Mission ${i + 1}`).slice(0, 17);
    ctx.fillText(footerLabel, px + panelW / 2, py + panelH - 14);
  }

  // Bottom Stats Strip
  const stripY = 450;
  drawRoundRect(ctx, 56, stripY, width - 112, 118, 22);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const totalStars = missionHistory.reduce(
    (acc, m) => acc + (m.starBonus > 0 ? Math.round(m.starBonus / 500) : 0),
    0
  );
  const totalOrbits = missionHistory.reduce(
    (acc, m) => acc + (m.slingshotBonus > 0 ? Math.round(m.slingshotBonus / 250) : 0),
    0
  );

  const metrics = [
    { label: 'FINAL SCORE', value: `${score.toLocaleString()}`, color: '#ffffff' },
    { label: 'PROBES / PAR', value: `${totalProbesUsed} / ${parProbes}`, color: accent },
    {
      label: 'BONUSES',
      value: `${totalStars}★  ${totalOrbits}◎`,
      color: '#fbbf24',
    },
    {
      label: dailyStats?.percentile ? 'DAILY RANK' : 'STREAK',
      value: dailyStats?.percentile
        ? `TOP ${Math.max(1, 100 - dailyStats.percentile)}%`
        : `${Math.max(1, streak)}d 🔥`,
      color: '#34d399',
    },
  ];

  const colW = (width - 112) / metrics.length;
  metrics.forEach((m, idx) => {
    const cx = 56 + idx * colW + colW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(m.label, cx, stripY + 42);

    ctx.fillStyle = m.color;
    ctx.font = '900 32px "JetBrains Mono", monospace';
    ctx.fillText(m.value, cx, stripY + 86);
  });

  // Footer CTA
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('Can you bend a cleaner trajectory?  Play free at minty.red/orbitdrop', width / 2, 600);

  return canvas;
}

export async function shareOrDownloadFlightCard(options, filename = 'orbitdrop-flight-log.png') {
  const canvas = renderFlightPathCard(options);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (
    blob &&
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    navigator.canShare
  ) {
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `OrbitDrop ${options.puzzleLabel || ''} Flight Log`,
          text: `🪐 OrbitDrop ${options.puzzleLabel || ''} — ${options.score?.toLocaleString()} pts (${options.totalProbesUsed} probes) ⚡ minty.red/orbitdrop`,
          files: [file],
        });
        return { method: 'native-image', success: true };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { method: 'dismissed', success: false };
        }
      }
    }
  }

  // Fallback: direct PNG download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { method: 'download', success: true };
}
