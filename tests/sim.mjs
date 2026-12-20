// Headless autopilot simulation: a simple PD controller flies the real flight
// model through the real wind field on final approach to the grass strip, for
// every sortie's wind strength, many seeds. Reports how often it lands grade B
// or better (landingGrader score >= 520) — the measured number in the README.
import { createPlane, stepPlane, clamp } from '../game/src/flightModel.js';
import { createWind, mulberry32 } from '../game/src/windGust.js';
import { gradeLanding } from '../game/src/landingGrader.js';
import { SORTIES } from '../game/src/campaignSorties.js';

export function flyApproach(seed, sortie) {
  const wind = createWind(seed * 31 + sortie.index * 977, sortie.windStrength);
  const hands = mulberry32(seed * 131 + sortie.index * 17); // imperfect human hands
  const p = createPlane({ x: (seed % 41) - 20, alt: 118, z: 1500, speed: 47, throttle: 0.6, fuel: 90 });
  const stripZ = 2380;
  const dt = 1 / 60;
  let t = 0;
  while (t < 90) {
    t += dt;
    const dist = Math.max(0, stripZ + 15 - p.z);
    const targetAlt = clamp(dist * 0.13, 0, 118);
    const targetSpeed = p.alt < 45 ? 35 : 46;
    // Desired sink rate chases the glidepath; flare inside 9 m.
    let desiredV = clamp((targetAlt - p.alt) * 0.42, -6.5, 4);
    if (p.alt < 9) desiredV = Math.max(desiredV, -1.7);
    const pitchCmd = clamp(desiredV / Math.max(20, p.speed * 0.82), -0.5, 0.5);
    const input = {
      pitch: clamp((pitchCmd - p.pitch) * 3.2 + (hands() - 0.5) * 0.55, -1, 1),
      roll: clamp((-p.x * 0.035 - p.heading * 2.4 - p.roll) * 2.6 + (hands() - 0.5) * 0.7, -1, 1),
      throttleDelta: clamp((targetSpeed - p.speed) * 0.25, -1, 1),
    };
    stepPlane(p, input, dt, wind.sample(p.z, t));
    if (p.alt <= 0.5) {
      const onStrip = p.z >= stripZ && p.z <= 2660 && Math.abs(p.x) <= 21;
      const landing = gradeLanding({
        sink: Math.max(0, -p.vspeed), offset: p.x, speed: p.speed,
        rollDeg: p.roll * 180 / Math.PI, onStrip,
      });
      return { landed: onStrip, grade: landing.grade, score: landing.score };
    }
    if (p.z > 2800) return { landed: false, grade: '—', score: 0 };
  }
  return { landed: false, grade: '—', score: 0 };
}

export function runSim(runsPerSortie = 200) {
  let total = 0, landed = 0, gradeBorBetter = 0, gradeAorBetter = 0;
  for (const sortie of SORTIES) {
    for (let seed = 1; seed <= runsPerSortie; seed++) {
      const r = flyApproach(seed, sortie);
      total++;
      if (r.landed) landed++;
      if (r.score >= 520) gradeBorBetter++;
      if (r.score >= 720) gradeAorBetter++;
    }
  }
  return {
    total,
    landedPct: Math.round(landed / total * 100),
    gradeBorBetterPct: Math.round(gradeBorBetter / total * 100),
    gradeAorBetterPct: Math.round(gradeAorBetter / total * 100),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runSim(200);
  console.log(`autopilot approaches: ${r.total}`);
  console.log(`landed on strip: ${r.landedPct}%`);
  console.log(`grade B or better: ${r.gradeBorBetterPct}%`);
  console.log(`grade A or better: ${r.gradeAorBetterPct}%`);
}
