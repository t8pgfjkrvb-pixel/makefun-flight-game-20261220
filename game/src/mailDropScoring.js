// mailDropScoring: threading a ring and dropping a sack are both judged by how
// close to the middle you were. Bullseye rings and doorstep drops pay; a sack in
// the river pays nothing and the village writes a letter about it.

export function scoreRingPass(offsetMetres, ringRadius = 16) {
  if (offsetMetres > ringRadius) return { hit: false, points: 0, label: 'missed the ring' };
  const closeness = 1 - offsetMetres / ringRadius;
  const points = Math.round(120 + closeness * 380);
  const label = closeness > 0.82 ? 'dead centre' : closeness > 0.55 ? 'clean through'
    : closeness > 0.28 ? 'through, off-centre' : 'clipped the rim';
  return { hit: true, points, label };
}

export function scoreMailDrop(distanceMetres) {
  if (distanceMetres <= 12) return { points: 500, label: 'doorstep delivery' };
  if (distanceMetres <= 30) return { points: 320, label: 'in the village square' };
  if (distanceMetres <= 60) return { points: 160, label: 'a short walk for the postman' };
  if (distanceMetres <= 110) return { points: 50, label: 'somewhere in the fields' };
  return { points: 0, label: 'lost to the valley' };
}

// A dropped sack keeps the plane's forward speed and falls; wind shoves it too.
// Returns where it lands relative to the drop point, so leading the target matters.
export function simulateSack(plane, windCross = 0) {
  let x = plane.x, z = plane.z, alt = plane.alt, vz = plane.speed * 0.92, vx = windCross * 0.4, vy = plane.vspeed;
  const dt = 1 / 60;
  let guard = 0;
  while (alt > 0 && guard++ < 60 * 30) {
    vy -= 9.8 * dt;
    vz *= Math.pow(0.55, dt);            // drag bleeds the throw
    vx += (windCross - vx) * dt * 0.8;   // sack drifts with the wind
    x += vx * dt; z += vz * dt; alt += vy * dt;
  }
  return { x, z, fallSeconds: guard * dt };
}
