import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/leafletMap.css';
import { ZoomIn, ZoomOut, RotateCcw, CheckCircle2 } from 'lucide-react';

const TILE_URLS = {
  'prussian-ink':
    'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  'vintage-cream':
    'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  obsidian:
    'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
};

function calculateFlatFlightArc(lat1, lon1, lat2, lon2, numPoints = 36) {
  lon1 = ((((lon1 + 180) % 360) + 360) % 360) - 180;
  lon2 = ((((lon2 + 180) % 360) + 360) % 360) - 180;

  let dLon = lon2 - lon1;
  while (dLon > 180) dLon -= 360;
  while (dLon < -180) dLon += 360;

  const dLat = lat2 - lat1;
  const dist = Math.sqrt(dLon * dLon + dLat * dLat);
  if (dist < 0.1) return [[lat1, lon1], [lat2, lon2]];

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

function createPinIcon(fillColor, ringColor) {
  return L.divIcon({
    className: 'shared-leaflet-pin-wrapper',
    html: `
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" style="filter: drop-shadow(0 2px 5px rgba(0,0,0,0.45));">
        <circle cx="13" cy="13" r="9" fill="${fillColor}" fill-opacity="0.24" stroke="${fillColor}" stroke-width="2"/>
        <circle cx="13" cy="13" r="4.5" fill="${fillColor}" stroke="${ringColor}" stroke-width="1.8"/>
      </svg>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

export function LeafletMap({
  theme = 'vintage-cream',
  userPin = null,
  onPinChange,
  isLocked = false,
  targetGeoJson = null,
  familyGeoJson = null,
  closestPoint = null,
  distanceKm = null,
  isInsideRegion = false,
  className = '',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const userMarkerRef = useRef(null);
  const revealLayerRef = useRef(null);
  const isLockedRef = useRef(isLocked);
  const onPinChangeRef = useRef(onPinChange);
  const [zoomLevel, setZoomLevel] = useState(2);

  isLockedRef.current = isLocked;
  onPinChangeRef.current = onPinChange;

  const isLight = theme === 'vintage-cream';

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [24, 12],
      zoom: 2,
      minZoom: 1,
      maxZoom: 10,
      zoomControl: false,
      worldCopyJump: true,
      maxBounds: [
        [-82, -195],
        [84, 195],
      ],
      maxBoundsViscosity: 0.7,
    });

    const tileUrl = TILE_URLS[theme] || TILE_URLS['vintage-cream'];
    L.tileLayer(tileUrl, {
      maxZoom: 12,
      minZoom: 1,
      attribution: '&copy; Esri',
    }).addTo(map);

    map.on('click', (e) => {
      if (isLockedRef.current || !onPinChangeRef.current) return;
      const lat = Math.max(-82, Math.min(82, Math.round(e.latlng.lat * 100) / 100));
      let lng = e.latlng.lng;
      while (lng > 180) lng -= 360;
      while (lng < -180) lng += 360;
      lng = Math.round(lng * 100) / 100;
      onPinChangeRef.current({ lat, lng });
    });

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [theme]);

  // Sync user pin marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
      userMarkerRef.current = null;
    }

    if (userPin) {
      const icon = isLight
        ? createPinIcon('#0d1b2a', '#f4f1ea')
        : createPinIcon('#f4a261', '#0d1b2a');
      userMarkerRef.current = L.marker([userPin.lat, userPin.lng], { icon }).addTo(map);
    }
  }, [userPin, isLight]);

  // Sync locked reveal: broad family zone + exact homeland GeoJSON + flight arc + bounds fit
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (revealLayerRef.current) {
      map.removeLayer(revealLayerRef.current);
      revealLayerRef.current = null;
    }

    if (!isLocked) {
      if (!userPin) {
        map.setView([24, 12], 2, { animate: true });
      }
      return;
    }

    const group = L.featureGroup();

    if (familyGeoJson) {
      L.geoJSON(familyGeoJson, {
        style: {
          color: isLight ? '#2c4766' : '#8da9c4',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: isLight ? '#2c4766' : '#8da9c4',
          fillOpacity: 0.08,
        },
      }).addTo(group);
    }

    let targetLayer = null;
    if (targetGeoJson) {
      targetLayer = L.geoJSON(targetGeoJson, {
        style: {
          color: '#e76f51',
          weight: 2.5,
          fillColor: '#e76f51',
          fillOpacity: 0.28,
        },
      }).addTo(group);
    }

    if (userPin && closestPoint && !isInsideRegion && distanceKm > 0) {
      const arcPoints = calculateFlatFlightArc(
        userPin.lat,
        userPin.lng,
        closestPoint.lat,
        closestPoint.lng
      );
      L.polyline(arcPoints, {
        color: isLight ? '#0d1b2a' : '#f4a261',
        weight: 2.2,
        className: 'shared-flight-arc',
      }).addTo(group);

      L.circleMarker([closestPoint.lat, closestPoint.lng], {
        radius: 4.5,
        color: '#f4f1ea',
        weight: 1.5,
        fillColor: '#e76f51',
        fillOpacity: 1,
      }).addTo(group);
    }

    group.addTo(map);
    revealLayerRef.current = group;

    // Auto-fit bounds to frame both player pin and homeland polygon
    try {
      const bounds = targetLayer ? targetLayer.getBounds() : group.getBounds();
      if (userPin) {
        bounds.extend([userPin.lat, userPin.lng]);
      }
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 6, animate: true });
      }
    } catch {}
  }, [isLocked, targetGeoJson, familyGeoJson, userPin, closestPoint, isInsideRegion, distanceKm, isLight]);

  const handleResetView = useCallback(() => {
    mapRef.current?.setView([24, 12], 2, { animate: true });
  }, []);

  return (
    <div
      className={`shared-leaflet-container theme-${theme} w-full h-full min-h-[240px] ${className}`}
    >
      <div ref={containerRef} className="w-full h-full min-h-[240px]" />

      {/* Top-Left Status Badge */}
      <div className="absolute top-2.5 left-2.5 z-[400] pointer-events-none">
        {isLocked && isInsideRegion ? (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d1b2a]/90 border border-[#e76f51] text-[#f4f1ea] text-[10px] font-mono font-bold uppercase tracking-wider shadow-md">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#e76f51]" />
            Inside Homeland • 0 km
          </div>
        ) : (
          <div className="px-2 py-1 rounded-md bg-[#0d1b2a]/85 border border-[#2c4766] text-[#f4f1ea]/90 text-[10px] font-mono uppercase tracking-wider">
            {isLocked ? 'Homeland Region' : userPin ? 'Pin Placed • Tap to Move' : 'Tap Map to Pin'}
          </div>
        )}
      </div>

      {/* Top-Right Zoom Controls */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex flex-col gap-1">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          className="p-1.5 rounded-md bg-[#0d1b2a]/85 hover:bg-[#13263b] border border-[#2c4766] text-[#f4f1ea] transition-colors"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          className="p-1.5 rounded-md bg-[#0d1b2a]/85 hover:bg-[#13263b] border border-[#2c4766] text-[#f4f1ea] transition-colors"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        {zoomLevel > 2 && (
          <button
            type="button"
            onClick={handleResetView}
            className="p-1.5 rounded-md bg-[#0d1b2a]/85 hover:bg-[#13263b] border border-[#2c4766] text-[#f4a261] transition-colors"
            aria-label="Reset map view"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export default LeafletMap;
