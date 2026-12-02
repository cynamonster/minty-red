import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  geoOrthographic,
  geoEquirectangular,
  geoPath,
  geoGraticule,
  geoDistance,
} from 'd3-geo';
import { WORLD_LAND_110M } from '../datasets/worldLand110m';
import {
  formatDegrees,
  interpolateGreatCirclePoints,
  interpolateRhumbLinePoints,
} from '../datasets/waypoints';
import { Globe, Map, Plane, Sparkles } from 'lucide-react';
import { trackEvent } from '../../../shared/analytics/analyticsService';
import { soundEngine } from '../../../shared/audio/soundEngine';

const GRATICULE_GEOJSON = geoGraticule().step([30, 30])();
const EQUATOR_GEOJSON = { type: 'LineString', coordinates: [[-180, 0], [180, 0]] };

export function GeodesicRevealCard({ waypoint }) {
  const canvasRef = useRef(null);
  const [viewMode, setViewMode] = useState('globe'); // 'globe' | 'flat'
  const animFrameRef = useRef(null);

  // Interactive drag-to-spin state stored in refs for 0 React re-renders during drag/animation
  const dragStateRef = useRef({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
    userInteracted: false,
  });

  // Reset view mode when waypoint changes
  useEffect(() => {
    setViewMode('globe');
    dragStateRef.current.userInteracted = false;
  }, [waypoint?.id]);

  const toggleViewMode = useCallback(() => {
    soundEngine.playTap();
    setViewMode((prev) => {
      const next = prev === 'globe' ? 'flat' : 'globe';
      try {
        trackEvent('bearings_globe_toggle', {
          view_mode: next,
          route_id: waypoint?.id || 'unknown',
          is_mercator_trap: Boolean(waypoint?.isMercatorTrap),
        });
      } catch {}
      return next;
    });
  }, [waypoint]);

  const handleGlobePointerDown = (e) => {
    if (viewMode !== 'globe') return;
    e.stopPropagation();
    dragStateRef.current.isDragging = true;
    dragStateRef.current.userInteracted = true;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastY = e.clientY;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleGlobePointerMove = (e) => {
    if (!dragStateRef.current.isDragging || viewMode !== 'globe') return;
    e.stopPropagation();
    const dx = e.clientX - dragStateRef.current.lastX;
    const dy = e.clientY - dragStateRef.current.lastY;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastY = e.clientY;

    dragStateRef.current.yaw += dx * 1.1;
    dragStateRef.current.pitch = Math.max(-75, Math.min(75, dragStateRef.current.pitch - dy * 1.1));
  };

  const handleGlobePointerUp = (e) => {
    if (!dragStateRef.current.isDragging) return;
    e.stopPropagation();
    dragStateRef.current.isDragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  useEffect(() => {
    if (!waypoint || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssSize = 104;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = cssSize * dpr;
    canvas.height = cssSize * dpr;

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const radius = 48;

    const lon1 = waypoint.origin.lon;
    const lat1 = waypoint.origin.lat;
    let lon2 = waypoint.dest.lon;
    const lat2 = waypoint.dest.lat;

    // Normalize across the 180° dateline for route midpoint calculation
    let dLon = lon2 - lon1;
    if (dLon > 180) lon2 -= 360;
    if (dLon < -180) lon2 += 360;

    const midLon = (lon1 + lon2) / 2;
    const midLat = (lat1 + lat2) / 2;
    const initialPitch = Math.max(-45, Math.min(45, -midLat * 0.78));

    dragStateRef.current.yaw = -midLon - 12;
    dragStateRef.current.pitch = initialPitch;

    const gcCoords = interpolateGreatCirclePoints(lat1, lon1, lat2, lon2, 72);
    const gcGeoJSON = { type: 'LineString', coordinates: gcCoords };

    const rhumbCoords = interpolateRhumbLinePoints(lat1, lon1, lat2, lon2, 72);
    const rhumbGeoJSON = { type: 'LineString', coordinates: rhumbCoords };

    // Reusable projection instances (zero allocations inside RAF loop!)
    const orthoProjection = geoOrthographic()
      .scale(radius)
      .translate([cx, cy])
      .clipAngle(90);

    const flatProjection = geoEquirectangular()
      .scale(22)
      .translate([cx, cy])
      .rotate([-midLon, 0])
      .center([0, Math.max(-45, Math.min(45, midLat * 0.6))]);

    const drawScene = (projection, isGlobe) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssSize, cssSize);

      // Clip to circular instrument lens
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // 1. Ocean fill
      if (isGlobe) {
        const oceanGrad = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, radius + 4);
        oceanGrad.addColorStop(0, '#121826');
        oceanGrad.addColorStop(0.65, '#0b0f18');
        oceanGrad.addColorStop(1, '#05070b');
        ctx.fillStyle = oceanGrad;
      } else {
        ctx.fillStyle = '#090d14';
      }
      ctx.fillRect(0, 0, cssSize, cssSize);

      const pathGen = geoPath(projection, ctx);

      // 2. Graticule
      ctx.beginPath();
      pathGen(GRATICULE_GEOJSON);
      ctx.strokeStyle = '#1e2536';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      // 3. Equator highlight
      ctx.beginPath();
      pathGen(EQUATOR_GEOJSON);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // 4. Continents
      ctx.beginPath();
      pathGen(WORLD_LAND_110M);
      ctx.fillStyle = '#1a2030';
      ctx.fill();
      ctx.strokeStyle = '#313a52';
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // 5. Dashed Sky-Blue Flat Rhumb Line
      ctx.save();
      ctx.beginPath();
      pathGen(rhumbGeoJSON);
      ctx.setLineDash([3, 2.5]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // 6. Glowing Orange Great-Circle Geodesic Arc
      ctx.save();
      ctx.beginPath();
      pathGen(gcGeoJSON);
      ctx.shadowColor = '#ff5722';
      ctx.shadowBlur = 7;
      ctx.strokeStyle = '#ff5722';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // 7. Origin (Orange) & Destination (Sky Blue) Pins
      const centerLonLat = isGlobe
        ? [-dragStateRef.current.yaw, -dragStateRef.current.pitch]
        : null;

      const drawPin = (lon, lat, fill) => {
        if (isGlobe && centerLonLat && geoDistance([lon, lat], centerLonLat) >= Math.PI / 2) {
          return;
        }
        const pt = projection([lon, lat]);
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return;

        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 5, 0, Math.PI * 2);
        ctx.fillStyle = fill === '#ff5722' ? 'rgba(255, 87, 34, 0.3)' : 'rgba(56, 189, 248, 0.3)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 2.8, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      };

      drawPin(lon1, lat1, '#ff5722');
      drawPin(waypoint.dest.lon, waypoint.dest.lat, '#38bdf8');

      // 8. Atmosphere Rim Corona (Globe mode)
      if (isGlobe) {
        const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.78, cx, cy, radius);
        rimGrad.addColorStop(0, 'rgba(255, 87, 34, 0)');
        rimGrad.addColorStop(1, 'rgba(255, 87, 34, 0.28)');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer lens border
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = isGlobe ? 'rgba(255, 87, 34, 0.45)' : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();
    };

    if (viewMode === 'flat') {
      drawScene(flatProjection, false);
      return;
    }

    // Smooth 60fps Canvas Orthographic Globe with smart arc slowdown + drag override
    const renderFrame = () => {
      if (!dragStateRef.current.isDragging) {
        const viewLon = ((-dragStateRef.current.yaw % 360) + 360) % 360;
        const targetLon = ((midLon % 360) + 360) % 360;
        let diff = Math.abs(viewLon - targetLon);
        if (diff > 180) diff = 360 - diff;

        let speed;
        if (dragStateRef.current.userInteracted) {
          speed = 0.16; // Gentle drift after manual spin
        } else if (diff < 70) {
          const t = diff / 70;
          speed = 0.12 + 0.48 * (1 - Math.cos((t * Math.PI) / 2));
        } else {
          const t = (diff - 70) / 110;
          speed = 0.6 + 1.45 * Math.sin((t * Math.PI) / 2);
        }
        dragStateRef.current.yaw += speed;
      }

      orthoProjection.rotate([dragStateRef.current.yaw, dragStateRef.current.pitch]);
      drawScene(orthoProjection, true);

      animFrameRef.current = requestAnimationFrame(renderFrame);
    };

    animFrameRef.current = requestAnimationFrame(renderFrame);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [waypoint, viewMode]);

  if (!waypoint) return null;

  return (
    <div className="w-full rounded-2xl bg-[#11131a] border border-orange-500/40 shadow-xl p-3 flex items-center gap-3 animate-fadeIn select-none">
      {/* Left: Interactive 60fps Canvas Globe / Flat Projection + Toggle */}
      <div className="flex flex-col items-center gap-1.5 shrink-0">
        <div
          onPointerDown={handleGlobePointerDown}
          onPointerMove={handleGlobePointerMove}
          onPointerUp={handleGlobePointerUp}
          onPointerCancel={handleGlobePointerUp}
          className={`relative w-[104px] h-[104px] rounded-full overflow-hidden bg-[#07090e] shadow-inner touch-none ${
            viewMode === 'globe' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
          }`}
          title={viewMode === 'globe' ? 'Drag to rotate 3D globe' : 'Flat equirectangular projection'}
        >
          <canvas
            ref={canvasRef}
            className="w-[104px] h-[104px] block"
          />
        </div>

        <button
          type="button"
          onClick={toggleViewMode}
          className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider border flex items-center gap-1 transition-all active:scale-95 ${
            viewMode === 'globe'
              ? 'bg-orange-500/15 border-orange-500/40 text-orange-300 hover:bg-orange-500/25'
              : 'bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25'
          }`}
        >
          {viewMode === 'globe' ? (
            <>
              <Globe className="w-2.5 h-2.5" />
              <span>3D • Flat?</span>
            </>
          ) : (
            <>
              <Map className="w-2.5 h-2.5" />
              <span>Flat • 3D?</span>
            </>
          )}
        </button>
      </div>

      {/* Right: Why Explanation + Arc vs Flat Telemetry */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 text-left">
        <div>
          <div className="flex items-center justify-between gap-1.5 mb-1 flex-wrap">
            <span className="text-[10px] font-black font-mono uppercase text-orange-400 flex items-center gap-1 leading-tight">
              {waypoint.isBossArc ? (
                <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
              ) : (
                <Plane className="w-3 h-3 text-orange-400 shrink-0" />
              )}
              <span className="truncate">{waypoint.whyTitle || 'SPHERICAL GEODESIC'}</span>
            </span>

            {waypoint.isMercatorTrap && (
              <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 font-bold border border-orange-500/35 shrink-0">
                Δ{Math.round(waypoint.mercatorTrapDelta)}° TRAP
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-300 leading-snug font-sans">
            {waypoint.whyText}
          </p>
        </div>

        {/* Contrast Legend: Great-Circle Arc vs Flat Rhumb */}
        <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800/90 text-[10px] font-mono">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-1 bg-[#ff5722] rounded-full shrink-0" />
            <span className="text-slate-400 truncate">
              Arc:{' '}
              <strong className="text-white">
                {formatDegrees(waypoint.trueBearing)} {waypoint.heading}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-0.5 border-t-2 border-dashed border-[#38bdf8] shrink-0" />
            <span className="text-slate-400 truncate">
              Flat:{' '}
              <strong className="text-sky-300">
                {formatDegrees(waypoint.rhumbBearing)} {waypoint.rhumbHeading}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
