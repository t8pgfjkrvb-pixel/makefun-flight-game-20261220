// terrainValley: the world itself — a river winding between terraced fields,
// six villages with their lamps still lit, tree lines, and one mown grass strip
// at the far end of every sortie. Seeded, so a screenshot scene is the same
// valley every time, and the ground height function is the one the plane hits.

import { mulberry32 } from './windGust.js';

export const VALLEY_LENGTH = 2700;      // metres per sortie
export const STRIP = { z0: 2380, z1: 2660, halfWidth: 15 };
export const riverCentre = (z) => 30 * Math.sin(z * 0.0038 + 1.1);

// Ground height: flat valley floor, terraces stepping up both sides.
export function groundHeight(x, z) {
  const ax = Math.abs(x);
  if (ax < 78) return 0;
  const step = Math.floor((ax - 78) / 22);
  return Math.min(150, step * 13 + Math.max(0, ax - 240) * 0.55);
}

// Dawn sun, low in the east: ahead and to the right, where the renderer
// paints the sun disc. Direction points from the ground toward the sun.
const SUN_RAW = { x: 0.82, y: 0.45, z: 0.3 };
const SUN_LEN = Math.hypot(SUN_RAW.x, SUN_RAW.y, SUN_RAW.z);
export const SUN_DIRECTION = {
  x: SUN_RAW.x / SUN_LEN, y: SUN_RAW.y / SUN_LEN, z: SUN_RAW.z / SUN_LEN,
};

// Slope lighting for one terrain facet (the quad between x0..x1, zNear..zFar).
// The facet normal comes from the same groundHeight the plane collides with,
// so a terrace wall facing the sun lights up warm while the opposite wall
// falls into cool shade — that contrast is what makes altitude and the
// valley's depth read at a glance. Returns a brightness multiplier, a
// warm(+)/cool(-) tint, and the signed cross-valley slope.
export function facetLight(x0, x1, zNear, zFar) {
  const dx = Math.max(1, x1 - x0);
  const dz = Math.max(1, zFar - zNear);
  // Height gradient across the facet, averaged over its near and far edges.
  const slopeX = ((groundHeight(x1, zFar) - groundHeight(x0, zFar))
    + (groundHeight(x1, zNear) - groundHeight(x0, zNear))) / (2 * dx);
  const slopeZ = ((groundHeight(x0, zFar) - groundHeight(x0, zNear))
    + (groundHeight(x1, zFar) - groundHeight(x1, zNear))) / (2 * dz);
  // Surface normal of the height field: (-dh/dx, 1, -dh/dz), normalized.
  const inv = 1 / Math.hypot(slopeX, 1, slopeZ);
  const dot = (-slopeX * SUN_DIRECTION.x + SUN_DIRECTION.y - slopeZ * SUN_DIRECTION.z) * inv;
  const diffuse = Math.max(0, dot);
  return {
    // Ambient dawn skylight keeps shaded walls readable, never black.
    brightness: 0.66 + 0.58 * diffuse,
    warmth: Math.max(-1, Math.min(1, (dot - SUN_DIRECTION.y) * 1.5)),
    slope: slopeX,
  };
}

export function buildValley(seed, sortie) {
  const rand = mulberry32(seed * 7919 + sortie.index * 104729);
  const villages = [];
  // Destination village beside the drop target, plus scenery hamlets.
  const dropZ = 1500 + rand() * 250;
  const dropX = (rand() < 0.5 ? -1 : 1) * (26 + rand() * 18);
  villages.push(makeVillage(rand, dropX, dropZ, sortie.village, true));
  for (let i = 0; i < 3; i++) {
    villages.push(makeVillage(rand, (rand() < 0.5 ? -1 : 1) * (34 + rand() * 46), 350 + i * 650 + rand() * 300, '', false));
  }
  const rings = [];
  for (let i = 0; i < sortie.rings; i++) {
    rings.push({
      x: (rand() * 2 - 1) * 44,
      alt: 62 + rand() * 78,
      z: 620 + i * 640 + rand() * 160,
      radius: 16, hit: null, label: '',
    });
  }
  const trees = [];
  for (let i = 0; i < 340; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const x = side * (52 + rand() * 150);
    trees.push({ x, z: rand() * VALLEY_LENGTH, s: 0.7 + rand() * 0.9, hue: rand() });
  }
  const clouds = Array.from({ length: 26 }, () => ({
    x: (rand() * 2 - 1) * 420, alt: 190 + rand() * 130, z: rand() * VALLEY_LENGTH, s: 0.7 + rand() * 1.3,
  }));
  return { villages, rings, trees, clouds, dropTarget: { x: dropX, z: dropZ }, strip: STRIP };
}

function makeVillage(rand, cx, cz, name, isTarget) {
  const houses = [];
  const n = isTarget ? 16 : 9;
  for (let i = 0; i < n; i++) {
    houses.push({
      x: cx + (rand() * 2 - 1) * 30, z: cz + (rand() * 2 - 1) * 55,
      w: 7 + rand() * 5, h: 5 + rand() * 4, roof: rand(), lit: rand() < 0.75,
    });
  }
  return { x: cx, z: cz, name, isTarget, houses };
}
