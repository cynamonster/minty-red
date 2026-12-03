import fs from 'node:fs';
import { geoOrthographic, geoPath, geoGraticule } from 'd3-geo';
import { WORLD_LAND_110M } from '../src/games/bearings/datasets/worldLand110m.js';
import {
  interpolateGreatCirclePoints,
  interpolateRhumbLinePoints,
} from '../src/games/bearings/datasets/waypoints.js';

const SIZE = 320;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 155;

const LONDON = { name: 'London', lat: 51.5074, lon: -0.1278 };
const GIZA = { name: 'Giza', lat: 29.9792, lon: 31.1342 };

const midLon = (LONDON.lon + GIZA.lon) / 2;
const midLat = (LONDON.lat + GIZA.lat) / 2;
const yaw = -midLon - 6;
const pitch = Math.max(-45, Math.min(45, -midLat * 0.78));

const projection = geoOrthographic()
  .scale(RADIUS)
  .translate([CX, CY])
  .clipAngle(90)
  .rotate([yaw, pitch, 0]);

function capturePaths(geojson) {
  const paths = [];
  let current = null;
  const ctx = {
    beginPath() {},
    moveTo(x, y) {
      current = { points: [[Number(x.toFixed(2)), Number(y.toFixed(2))]], closed: false };
      paths.push(current);
    },
    lineTo(x, y) {
      if (current) {
        current.points.push([Number(x.toFixed(2)), Number(y.toFixed(2))]);
      }
    },
    closePath() {
      if (current) current.closed = true;
    },
  };
  geoPath(projection, ctx)(geojson);
  return paths.filter((p) => p.points.length > 1);
}

const graticuleGeoJSON = geoGraticule().step([30, 30])();
const equatorGeoJSON = { type: 'LineString', coordinates: [[-180, 0], [180, 0]] };
const gcGeoJSON = {
  type: 'LineString',
  coordinates: interpolateGreatCirclePoints(LONDON.lat, LONDON.lon, GIZA.lat, GIZA.lon, 72),
};
const rhumbGeoJSON = {
  type: 'LineString',
  coordinates: interpolateRhumbLinePoints(LONDON.lat, LONDON.lon, GIZA.lat, GIZA.lon, 72),
};

const londonPt = projection([LONDON.lon, LONDON.lat]);
const gizaPt = projection([GIZA.lon, GIZA.lat]);

const out = {
  size: SIZE,
  radius: RADIUS,
  graticule: capturePaths(graticuleGeoJSON),
  equator: capturePaths(equatorGeoJSON),
  land: capturePaths(WORLD_LAND_110M),
  rhumb: capturePaths(rhumbGeoJSON),
  greatCircle: capturePaths(gcGeoJSON),
  origin: londonPt ? [Number(londonPt[0].toFixed(2)), Number(londonPt[1].toFixed(2))] : null,
  dest: gizaPt ? [Number(gizaPt[0].toFixed(2)), Number(gizaPt[1].toFixed(2))] : null,
};

fs.writeFileSync('/tmp/bearings-og-globe.json', JSON.stringify(out));
console.log(
  `Rendered bearings OG globe JSON (land=${out.land.length}, gc=${out.greatCircle[0]?.points.length || 0} pts)`
);
