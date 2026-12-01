import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/relicMap.css';
import { Target, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

/**
 * Centralized tile source configuration for easy future migration to self-hosted Protomaps/PMTiles.
 */
const RELIC_TILE_BASE_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile';
const RELIC_TILE_URL_TEMPLATE = `${RELIC_TILE_BASE_URL}/{z}/{y}/{x}`;

/**
 * Preload initial global map tiles so panning and zooming have zero pop-in latency.
 */
let tilesPreloaded = false;
function preloadMapTiles() {
  if (tilesPreloaded) return;
  tilesPreloaded = true;
  for (let z = 1; z <= 2; z++) {
    const count = Math.pow(2, z);
    for (let x = 0; x < count; x++) {
      for (let y = 0; y < count; y++) {
        const img = new Image();
        img.src = `${RELIC_TILE_BASE_URL}/${z}/${y}/${x}`;
      }
    }
  }
}

/**
 * Calculates a smooth 2D Mercator flat flight arc between two coordinates.
 * Shortest path wrapping across the 180° date line and upward convex lift.
 */
function calculateFlatFlightArc(lat1, lon1, lat2, lon2, numPoints = 40) {
  lon1 = ((((lon1 + 180) % 360) + 360) % 360) - 180;
  lon2 = ((((lon2 + 180) % 360) + 360) % 360) - 180;

  let dLon = lon2 - lon1;
  while (dLon > 180) dLon -= 360;
  while (dLon < -180) dLon += 360;

  const dLat = lat2 - lat1;
  const dist = Math.sqrt(dLon * dLon + dLat * dLat);

  if (dist < 0.1) {
    return [[lat1, lon1], [lat2, lon2]];
  }

  const lift = Math.min(8.5, dist * 0.08);
  const midLat = (lat1 + lat2) / 2 + lift;
  const midLon = (lon1 + lon2) / 2;

  const points = [];
  for (let i = 0; i <= numPoints; i++) {
    const t = i / numPoints;
    const lat = (1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * midLat + t * t * lat2;
    const lon = (1 - t) * (1 - t) * lon1 + 2 * (1 - t) * t * midLon + t * t * lon2;
    points.push([lat, lon]);
  }

  return points;
}

/**
 * Ivory diamond compass pin for player guess (Warm Obsidian Atlas)
 */
function createPlayerPinIcon(color = '#f5f0e6') {
  return L.divIcon({
    className: 'relic-pin-wrapper',
    html: `
      <div class="relic-pin-marker">
        <div class="relic-ground-ripple" style="border-color:${color};"></div>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" style="filter: drop-shadow(0 2px 6px rgba(0,0,0,0.85));">
          <path d="M14 2L24 14L14 26L4 14Z" stroke="${color}" stroke-width="2" fill="${color}" fill-opacity="0.28"/>
          <circle cx="14" cy="14" r="3.5" fill="${color}"/>
        </svg>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

/**
 * Burnished gold target medallion for true artifact origin
 */
function createTargetOriginIcon(color = '#d4af37') {
  return L.divIcon({
    className: 'relic-bullseye-wrapper',
    html: `
      <div class="relic-bullseye-marker">
        <div class="relic-bullseye-ring" style="border-color:${color};"></div>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" style="filter: drop-shadow(0 0 8px ${color});">
          <circle cx="16" cy="16" r="12" stroke="${color}" stroke-width="1.6"/>
          <circle cx="16" cy="16" r="6" stroke="${color}" stroke-width="1.3" stroke-dasharray="2 2"/>
          <circle cx="16" cy="16" r="3" fill="${color}"/>
        </svg>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

export function RelicLeafletMap({
  targetCoords,
  userPin,
  onPinChange,
  isLocked,
  className = '',
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);

  const markersLayerRef = useRef(null);
  const guessMarkerRef = useRef(null);
  const targetMarkerRef = useRef(null);
  const geodesicLineRef = useRef(null);

  const onPinChangeRef = useRef(onPinChange);
  const isLockedRef = useRef(isLocked);
  const lastPanZoomAtRef = useRef(0);
  useEffect(() => {
    onPinChangeRef.current = onPinChange;
  }, [onPinChange]);
  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  const [hudCoords, setHudCoords] = useState(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [20, 0],
      zoom: 2,
      minZoom: 1,
      maxZoom: 10,
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: true,
    });

    preloadMapTiles();

    L.tileLayer(RELIC_TILE_URL_TEMPLATE, {
      maxZoom: 16,
      attribution: '&copy; Esri &bull; OpenStreetMap',
      className: 'relic-dark-tiles',
      keepBuffer: 16,
      updateWhenIdle: false,
      updateWhenZooming: true,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);

    // Debounce accidental pin drops immediately after drag or pinch-zoom on mobile
    map.on('dragend zoomend', () => {
      lastPanZoomAtRef.current = Date.now();
    });

    map.on('click', (e) => {
      if (isLockedRef.current) return;
      if (Date.now() - lastPanZoomAtRef.current < 140) return;
      const { lat, lng } = e.latlng;
      let normalizedLng = lng;
      while (normalizedLng > 180) normalizedLng -= 360;
      while (normalizedLng < -180) normalizedLng += 360;

      const pinCoords = {
        lat: Math.round(lat * 1000) / 1000,
        lng: Math.round(normalizedLng * 1000) / 1000,
      };
      setHudCoords(pinCoords);
      if (onPinChangeRef.current) {
        onPinChangeRef.current(pinCoords);
      }
    });

    map.on('mousemove', (e) => {
      if (!isLockedRef.current) {
        let lng = e.latlng.lng;
        while (lng > 180) lng -= 360;
        while (lng < -180) lng += 360;
        setHudCoords({
          lat: Math.round(e.latlng.lat * 100) / 100,
          lng: Math.round(lng * 100) / 100,
        });
      }
    });

    mapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update Player Guess Pin Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markersLayerRef.current) return;

    if (userPin) {
      if (guessMarkerRef.current) {
        markersLayerRef.current.removeLayer(guessMarkerRef.current);
      }
      const marker = L.marker([userPin.lat, userPin.lng], {
        icon: createPlayerPinIcon('#f5f0e6'),
        zIndexOffset: 1000,
        interactive: false,
      });
      marker.addTo(markersLayerRef.current);
      guessMarkerRef.current = marker;
    } else {
      if (guessMarkerRef.current) {
        markersLayerRef.current.removeLayer(guessMarkerRef.current);
        guessMarkerRef.current = null;
      }
    }
  }, [userPin]);

  // Handle Result Locking (Target Marker & Temporal Trajectory Line & Framing)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markersLayerRef.current) return;

    // Clear previous round target / line
    if (targetMarkerRef.current) {
      markersLayerRef.current.removeLayer(targetMarkerRef.current);
      targetMarkerRef.current = null;
    }
    if (geodesicLineRef.current) {
      markersLayerRef.current.removeLayer(geodesicLineRef.current);
      geodesicLineRef.current = null;
    }

    if (isLocked && targetCoords) {
      // 1. Target Origin Medallion
      const targetMarker = L.marker([targetCoords.lat, targetCoords.lng], {
        icon: createTargetOriginIcon('#d4af37'),
        zIndexOffset: 950,
        interactive: false,
      });
      markersLayerRef.current.addLayer(targetMarker);
      targetMarkerRef.current = targetMarker;

      let arcPoints = null;

      // 2. Dotted Gold Trajectory Arc
      if (userPin) {
        const arc = calculateFlatFlightArc(
          userPin.lat,
          userPin.lng,
          targetCoords.lat,
          targetCoords.lng,
          45
        );
        arcPoints = arc;
        const geodesicLine = L.polyline(arc, {
          color: '#d4af37',
          weight: 2.8,
          className: 'relic-geodesic-line',
          interactive: false,
        });
        markersLayerRef.current.addLayer(geodesicLine);
        geodesicLineRef.current = geodesicLine;
      }

      // 3. Smooth Camera Framing to Fit Guess + Target + Arc
      const bounds = L.latLngBounds();
      if (userPin) bounds.extend([userPin.lat, userPin.lng]);
      bounds.extend([targetCoords.lat, targetCoords.lng]);

      if (arcPoints && arcPoints.length > 0) {
        for (let i = 0; i < arcPoints.length; i += 3) {
          bounds.extend(arcPoints[i]);
        }
      }

      if (bounds.isValid()) {
        setTimeout(() => {
          if (!mapRef.current) return;
          mapRef.current.invalidateSize({ animate: false });
          mapRef.current.flyToBounds(bounds, {
            paddingTopLeft: [36, 36],
            paddingBottomRight: [36, 44],
            maxZoom: 6,
            duration: 0.8,
            easeLinearity: 0.25,
          });
        }, 60);
      }
    } else if (!isLocked && !userPin) {
      // Smooth reset transition between rounds
      setHudCoords(null);
      setTimeout(() => {
        if (!mapRef.current) return;
        mapRef.current.invalidateSize({ animate: false });
        mapRef.current.flyTo([20, 0], 2, {
          duration: 0.4,
          easeLinearity: 0.5,
        });
      }, 60);
    }
  }, [isLocked, targetCoords, userPin]);

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut();
  }, []);

  const handleResetView = useCallback(() => {
    mapRef.current?.flyTo([20, 0], 2, { duration: 0.4 });
  }, []);

  const formatCoord = (val, isLat) => {
    if (val == null) return '--';
    const abs = Math.abs(val).toFixed(2);
    const dir = isLat ? (val >= 0 ? 'N' : 'S') : val >= 0 ? 'E' : 'W';
    return `${abs}°${dir}`;
  };

  return (
    <div className={`relic-map-container flex flex-col ${className}`}>
      {/* Map DOM Element */}
      <div ref={mapContainerRef} className="w-full h-full flex-1 z-0" />

      {/* Subtle Hairline Brass Corner Ticks (No CRT Scanlines) */}
      <div className="relic-hud-corner relic-hud-tl" />
      <div className="relic-hud-corner relic-hud-tr" />
      <div className="relic-hud-corner relic-hud-bl" />
      <div className="relic-hud-corner relic-hud-br" />

      {/* Floating Archival HUD: Coordinates & Status (constrained so it never overlaps zoom controls) */}
      <div className="absolute top-2.5 left-2.5 right-[112px] z-30 flex items-center pointer-events-none select-none">
        <div className="max-w-full px-2 py-1 rounded-md bg-[#100e0b]/90 backdrop-blur-md border border-[#d4af37]/35 shadow-lg text-[10px] font-mono tracking-wide flex items-center gap-1.5 overflow-hidden">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isLocked
                ? 'bg-[#d4af37]'
                : userPin
                ? 'bg-[#f5f0e6]'
                : 'bg-[#d4af37]/70'
            }`}
          />
          <span className="text-[#e5c470] font-bold uppercase shrink-0">
            {isLocked ? 'ORIGIN' : userPin ? 'PIN' : 'ATLAS'}
          </span>
          <span className="text-[#4a4337] shrink-0">|</span>
          <span className="text-[#e8e0d2] font-medium truncate">
            {userPin
              ? `${formatCoord(userPin.lat, true)} ${formatCoord(userPin.lng, false)}`
              : hudCoords
              ? `${formatCoord(hudCoords.lat, true)} ${formatCoord(hudCoords.lng, false)}`
              : 'TAP TO DROP PIN'}
          </span>
        </div>
      </div>

      {/* Touch & Navigation Controls Overlay */}
      <div className="absolute top-2.5 right-3 z-30 flex items-center gap-1.5 select-none">
        <button
          onClick={handleZoomIn}
          className="w-7 h-7 rounded-md bg-[#100e0b]/90 backdrop-blur-md border border-[#d4af37]/35 hover:border-[#d4af37] text-[#d6cec0] hover:text-[#e5c470] flex items-center justify-center shadow-lg active:scale-95 transition-all"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleZoomOut}
          className="w-7 h-7 rounded-md bg-[#100e0b]/90 backdrop-blur-md border border-[#d4af37]/35 hover:border-[#d4af37] text-[#d6cec0] hover:text-[#e5c470] flex items-center justify-center shadow-lg active:scale-95 transition-all"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleResetView}
          className="w-7 h-7 rounded-md bg-[#100e0b]/90 backdrop-blur-md border border-[#d4af37]/35 hover:border-[#d4af37] text-[#d6cec0] hover:text-[#e5c470] flex items-center justify-center shadow-lg active:scale-95 transition-all"
          title="Reset Global View"
          aria-label="Reset View"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Target origin label banner when locked */}
      {isLocked && targetCoords && (
        <div className="absolute bottom-3 left-3 z-30 pointer-events-none select-none max-w-[75%]">
          <div className="px-2.5 py-1 rounded-md bg-[#100e0b]/92 backdrop-blur-md border border-[#d4af37]/45 shadow-xl text-[11px] font-mono text-[#e8e0d2] truncate">
            <span className="text-[#e5c470] text-[10px] mr-1 font-bold">ORIGIN:</span>
            <span className="font-bold text-[#f5f0e6]">
              {targetCoords.label || 'Artifact Origin'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
