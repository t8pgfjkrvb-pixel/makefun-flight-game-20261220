// flightModel: the little prop plane's physics. Pitch and roll are flown, speed is
// earned: climbing bleeds airspeed, diving buys it back, and below stall speed the
// wing stops holding you up. Pure functions, no DOM, so tests can fly it headless.

export const STALL_SPEED = 26; // m/s, below this lift collapses
export const MAX_SPEED = 68;

export function createPlane(overrides = {}) {
  return {
    x: 0, alt: 120, z: 0,          // metres: lateral, altitude, down-valley
    speed: 44, vspeed: 0,          // m/s forward, m/s vertical
    pitch: 0, roll: 0, heading: 0, // radians; heading 0 = straight down the valley
    throttle: 0.62, fuel: 100, damage: 0,
    ...overrides,
  };
}

// input: { pitch: -1..1 (pull up positive), roll: -1..1, throttleDelta: -1..1 }
// wind:  { cross: m/s sideways push, sink: m/s downdraft }
export function stepPlane(p, input, dt, wind = { cross: 0, sink: 0 }) {
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt * 0.55, 0, 1);
  const authority = clamp(p.speed / 40, 0.35, 1.15); // controls go mushy when slow
  p.pitch = clamp(p.pitch + (input.pitch || 0) * dt * 0.85 * authority, -0.55, 0.5);
  p.roll = clamp(p.roll + (input.roll || 0) * dt * 1.7 * authority, -1.05, 1.05);
  if (!input.roll) p.roll *= Math.pow(0.35, dt); // wings level themselves, slowly
  if (!input.pitch) p.pitch *= Math.pow(0.5, dt);

  const stalled = p.speed < STALL_SPEED;
  // Engine thrust vs drag vs gravity along the flight path.
  const thrust = p.fuel > 0 ? p.throttle * 15.5 : 0;
  const drag = 0.0038 * p.speed * p.speed + Math.abs(p.roll) * 2.2;
  p.speed = clamp(p.speed + (thrust - drag - Math.sin(p.pitch) * 13.5) * dt, 8, MAX_SPEED);

  // Vertical speed chases pitch*speed; a stall drops the nose and the plane.
  const targetV = stalled ? -9 - (STALL_SPEED - p.speed) * 0.55 : Math.sin(p.pitch) * p.speed * 0.82;
  p.vspeed += (targetV - p.vspeed) * Math.min(1, dt * (stalled ? 1.4 : 2.6));
  if (stalled) p.pitch = clamp(p.pitch - dt * 0.7, -0.55, 0.5);

  p.heading = clamp(p.heading + Math.sin(p.roll) * dt * 0.42 * authority, -0.65, 0.65);
  if (!input.roll) p.heading *= Math.pow(0.45, dt); // valley flying: nose drifts back to centreline

  p.alt += (p.vspeed - (wind.sink || 0)) * dt;
  p.x += (Math.sin(p.heading) * p.speed + (wind.cross || 0)) * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.fuel = Math.max(0, p.fuel - dt * (0.55 + p.throttle * 1.5)); // full throttle drinks
  return p;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
