// Invariants for DAWN POST's systems. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlane, stepPlane, STALL_SPEED } from '../game/src/flightModel.js';
import { createWind } from '../game/src/windGust.js';
import { evaluateWarnings } from '../game/src/stallWarning.js';
import { scoreRingPass, scoreMailDrop, simulateSack } from '../game/src/mailDropScoring.js';
import { gradeLanding } from '../game/src/landingGrader.js';
import { investigate } from '../game/src/crashInvestigator.js';
import { SORTIES, totalRings } from '../game/src/campaignSorties.js';
import { groundHeight } from '../game/src/terrainValley.js';
import { runSim } from './sim.mjs';

test('campaign is 6 sorties and 18 rings, wind rising', () => {
  assert.equal(SORTIES.length, 6);
  assert.equal(totalRings(), 18);
  for (let i = 1; i < 6; i++) assert.ok(SORTIES[i].windStrength > SORTIES[i - 1].windStrength);
});

test('climbing bleeds speed and a stall drops the plane', () => {
  const p = createPlane({ speed: 40, throttle: 0.3 });
  for (let i = 0; i < 60 * 6; i++) stepPlane(p, { pitch: 1, roll: 0, throttleDelta: 0 }, 1 / 60);
  assert.ok(p.speed < STALL_SPEED + 4, `speed ${p.speed}`);
  const before = p.alt;
  for (let i = 0; i < 60 * 2; i++) stepPlane(p, { pitch: 0, roll: 0, throttleDelta: 0 }, 1 / 60);
  assert.ok(p.alt < before, 'stalled plane should descend');
});

test('fuel burns faster at full throttle', () => {
  const a = createPlane({ throttle: 1 }), b = createPlane({ throttle: 0.3 });
  for (let i = 0; i < 600; i++) {
    stepPlane(a, { pitch: 0, roll: 0, throttleDelta: 0 }, 1 / 60);
    stepPlane(b, { pitch: 0, roll: 0, throttleDelta: 0 }, 1 / 60);
  }
  assert.ok(a.fuel < b.fuel);
});

test('wind is deterministic per seed and pushes sideways', () => {
  const w1 = createWind(42, 0.9), w2 = createWind(42, 0.9);
  assert.deepEqual(w1.sample(1000, 5), w2.sample(1000, 5));
  let maxCross = 0;
  for (let t = 0; t < 60; t += 0.5) maxCross = Math.max(maxCross, Math.abs(w1.sample(1200, t).cross));
  assert.ok(maxCross > 2, `gusts should bite, max ${maxCross}`);
});

test('stall warning escalates ok -> near -> stall', () => {
  assert.equal(evaluateWarnings(createPlane({ speed: 50 })).stall, 'ok');
  assert.equal(evaluateWarnings(createPlane({ speed: STALL_SPEED + 3 })).stall, 'near');
  const stalled = evaluateWarnings(createPlane({ speed: STALL_SPEED - 2 }));
  assert.equal(stalled.stall, 'stall');
  assert.equal(stalled.horn, true);
});

test('ring and drop scoring reward accuracy monotonically', () => {
  assert.ok(scoreRingPass(1).points > scoreRingPass(8).points);
  assert.ok(scoreRingPass(8).points > scoreRingPass(15).points);
  assert.equal(scoreRingPass(20).hit, false);
  assert.ok(scoreMailDrop(5).points > scoreMailDrop(40).points);
  assert.equal(scoreMailDrop(200).points, 0);
});

test('a dropped sack carries forward and drifts with the wind', () => {
  const p = createPlane({ x: 0, z: 1000, alt: 90, speed: 46, vspeed: 0 });
  const calm = simulateSack(p, 0), windy = simulateSack(p, 8);
  assert.ok(calm.z > 1050, `sack should travel forward, landed z=${calm.z}`);
  assert.ok(windy.x > calm.x + 5, 'crosswind should shove the sack sideways');
});

test('landing grader: butter beats piano, off-strip scores zero', () => {
  const butter = gradeLanding({ sink: 0.7, offset: 1, speed: 34, rollDeg: 2, onStrip: true });
  const piano = gradeLanding({ sink: 5.5, offset: 12, speed: 52, rollDeg: 20, onStrip: true });
  assert.equal(butter.grade, 'S');
  assert.ok(butter.score > piano.score);
  assert.ok(piano.damage > butter.damage);
  assert.equal(gradeLanding({ sink: 1, offset: 40, speed: 34, rollDeg: 0, onStrip: false }).score, 0);
});

test('crash investigator builds a cause chain', () => {
  const report = investigate({
    outcome: 'crashed', minSpeed: 21, stallSeconds: 2.3, minFuel: 0, maxSink: 9,
    damage: 100, ringsHit: 1, ringsTotal: 3, dropLabel: '', landing: null,
    windNote: 'crosswind', refuelled: false,
  });
  assert.match(report.headline, /WHAT HAPPENED/);
  assert.ok(report.chain.length >= 4);
  assert.ok(report.chain.some((c) => /stalled/i.test(c)));
});

test('terraces rise away from the valley floor', () => {
  assert.equal(groundHeight(0, 1000), 0);
  assert.ok(groundHeight(160, 1000) > groundHeight(100, 1000));
  assert.ok(groundHeight(300, 1000) >= 100);
});

test('autopilot lands grade B or better in a sane share of approaches', () => {
  const r = runSim(60);
  assert.equal(r.total, 360);
  assert.ok(r.landedPct >= 55, `landed ${r.landedPct}%`);
  assert.ok(r.gradeBorBetterPct >= 30, `B+ ${r.gradeBorBetterPct}%`);
  assert.ok(r.gradeBorBetterPct <= 100);
});
