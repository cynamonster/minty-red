// Geodesic math, ray-casting point-in-polygon, GeoJSON ring extraction, and logarithmic scoring.

const EARTH_RADIUS_KM = 6371;

/**
 * Calculates great-circle distance between two points on Earth in km using Haversine formula.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

/**
 * Extracts outer polygon rings ([[lng, lat], ...]) from any GeoJSON Feature,
 * FeatureCollection, Polygon, or MultiPolygon.
 */
export function extractPolygonRings(geoJson) {
  if (!geoJson) return [];
  const rings = [];

  const collectGeometry = (geom) => {
    if (!geom) return;
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      rings.push(geom.coordinates[0]);
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates) {
        if (Array.isArray(poly?.[0])) rings.push(poly[0]);
      }
    } else if (geom.type === 'GeometryCollection' && Array.isArray(geom.geometries)) {
      for (const g of geom.geometries) collectGeometry(g);
    }
  };

  if (geoJson.type === 'FeatureCollection' && Array.isArray(geoJson.features)) {
    for (const f of geoJson.features) collectGeometry(f?.geometry);
  } else if (geoJson.type === 'Feature') {
    collectGeometry(geoJson.geometry);
  } else {
    collectGeometry(geoJson);
  }

  return rings;
}

/**
 * 2D Ray-Casting algorithm to check if a point is inside a polygon ring.
 * ring: array of [lng, lat] coordinates.
 */
export function isPointInPolygon(lng, lat, ring) {
  if (!ring || ring.length < 3) return false;
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks if (lat, lng) is inside ANY polygon in an array of polygon rings.
 */
export function isPointInAnyPolygon(lat, lng, polygons) {
  if (!polygons || polygons.length === 0) return false;
  for (let i = 0; i < polygons.length; i++) {
    if (isPointInPolygon(lng, lat, polygons[i])) {
      return true;
    }
  }
  return false;
}

function closestPointOnSegment(lat, lng, p1, p2) {
  let dLng = lng - p1[0];
  while (dLng > 180) dLng -= 360;
  while (dLng < -180) dLng += 360;

  let segDLng = p2[0] - p1[0];
  while (segDLng > 180) segDLng -= 360;
  while (segDLng < -180) segDLng += 360;

  const cosLat = Math.cos((lat * Math.PI) / 180);
  const x = dLng * cosLat;
  const y = lat - p1[1];
  const dx = segDLng * cosLat;
  const dy = p2[1] - p1[1];
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return { lat: p1[1], lng: p1[0] };
  }

  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / lenSq));
  let resultLng = p1[0] + t * segDLng;
  while (resultLng > 180) resultLng -= 360;
  while (resultLng < -180) resultLng += 360;

  return {
    lat: p1[1] + t * (p2[1] - p1[1]),
    lng: Math.round(resultLng * 1000) / 1000,
  };
}

/**
 * Evaluates the closest target point and Haversine distance in km to target polygons.
 * If user is inside any target polygon: returns distance 0 and user's own coords.
 */
export function getClosestPointAndDistance(lat, lng, targetPolygons, fallbackCentroid) {
  if (!targetPolygons || targetPolygons.length === 0) {
    if (fallbackCentroid) {
      const d = haversineDistanceKm(lat, lng, fallbackCentroid.lat, fallbackCentroid.lng);
      return { distanceKm: Math.round(d), closestPoint: fallbackCentroid, isInsideCore: d <= 200 };
    }
    return { distanceKm: 0, closestPoint: { lat, lng }, isInsideCore: true };
  }

  if (isPointInAnyPolygon(lat, lng, targetPolygons)) {
    return {
      distanceKm: 0,
      closestPoint: { lat, lng },
      isInsideCore: true,
    };
  }

  let minDistance = Infinity;
  let bestPoint = null;

  for (let pIdx = 0; pIdx < targetPolygons.length; pIdx++) {
    const ring = targetPolygons[pIdx];
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const p1 = ring[i];
      const p2 = ring[(i + 1) % n];

      const dVertex = haversineDistanceKm(lat, lng, p1[1], p1[0]);
      if (dVertex < minDistance) {
        minDistance = dVertex;
        bestPoint = { lat: p1[1], lng: p1[0] };
      }

      const projected = closestPointOnSegment(lat, lng, p1, p2);
      const dSegment = haversineDistanceKm(lat, lng, projected.lat, projected.lng);
      if (dSegment < minDistance) {
        minDistance = dSegment;
        bestPoint = projected;
      }
    }
  }

  return {
    distanceKm: Math.round(minDistance),
    closestPoint: bestPoint || fallbackCentroid || { lat, lng },
    isInsideCore: false,
  };
}

/**
 * Logarithmic distance-to-region scoring (0 - 5000 pts):
 * Inside region or <= 35 km from border => 5,000 pts
 * >= 5,000 km => 0 pts
 */
const LN_BORDER_RANGE = Math.log(5000 / 35);

export function calculateRegionScore(distanceKm) {
  if (distanceKm <= 35) return 5000;
  if (distanceKm >= 5000) return 0;
  const score = 5000 * (1 - Math.log(distanceKm / 35) / LN_BORDER_RANGE);
  return Math.max(0, Math.min(5000, Math.round(score)));
}
