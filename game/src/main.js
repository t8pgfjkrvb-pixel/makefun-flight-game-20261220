// DAWN POST — main: game states, input, and the hand-rolled Canvas 2D renderer.
// A dawn mail run over a terraced river valley: thread 3 rings, drop the sack on
// the village, then grease the grass strip, six sorties before the light goes.
// The systems live in their own modules (flightModel, windGust, stallWarning,
// mailDropScoring, landingGrader, crashInvestigator, campaignSorties); this file
// wires them together and paints the valley. No assets, no network.

import { createPlane, stepPlane, clamp, STALL_SPEED } from './flightModel.js';
import { createWind } from './windGust.js';
import { evaluateWarnings } from './stallWarning.js';
import { scoreRingPass, scoreMailDrop, simulateSack } from './mailDropScoring.js';
import { gradeLanding } from './landingGrader.js';
import { investigate } from './crashInvestigator.js';
import { SORTIES, REFITS, VILLAGES } from './campaignSorties.js';
import { buildValley, groundHeight, riverCentre, facetLight, VALLEY_LENGTH } from './terrainValley.js';
import { createCamera, updateCamera, project } from './chaseCamera.js';
import { drawPanel, wrapText } from './instrumentPanel.js';
import { drawDebrief, roundRect } from './debriefReport.js';
import { createAudio } from './audioSynth.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
const audio = createAudio();

const G = {
  state: 'title', // title | flying | debrief | refit | campaignEnd
  sortieIndex: 0, score: 0, stamps: VILLAGES.map((name) => ({ name, done: false })),
  refits: { tank: 0, engine: 0 }, damageCarry: 0,
  plane: null, valley: null, wind: null, cam: createCamera(),
  time: 0, dayLeft: 0, sacks: 2, falling: [], messages: [],
  recorder: null, debrief: null, paused: false, help: false,
  refuelCooldown: 0, hornTimer: 0, shake: 0,
};

function startSortie(index) {
  const sortie = SORTIES[index];
  G.sortieIndex = index;
  G.valley = buildValley(seed, sortie);
  G.wind = createWind(seed * 31 + index * 977, sortie.windStrength);
  G.plane = createPlane({
    x: -6, alt: 124, z: 60, speed: 46, throttle: 0.66,
    fuel: sortie.startFuel + G.refits.tank * 35,
    damage: G.damageCarry,
  });
  G.cam = createCamera();
  G.cam.x = G.plane.x; G.cam.alt = G.plane.alt + 13; G.cam.z = G.plane.z - 46;
  G.dayLeft = sortie.daySeconds;
  G.sacks = 2; G.falling = []; G.messages = [];
  G.recorder = { minSpeed: 99, stallSeconds: 0, minFuel: 100, maxSink: 0, refuelled: false, dropLabel: '', ringsHit: 0 };
  G.state = 'flying'; G.paused = false;
  say(`Sortie ${index + 1} — ${sortie.village}. ${sortie.brief}`, 4.5);
}

function say(text, seconds = 2.6, color = '#ffe9bf') {
  G.messages.push({ text, until: G.time + seconds, color });
  if (G.messages.length > 3) G.messages.shift();
}

// ---------- input ----------
const keys = {};
let mouseSteer = null;
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  audio.start();
  if (k === 'm') { const m = audio.toggleMute(); say(m ? 'Sound off' : 'Sound on', 1.2); }
  if (k === 'h') G.help = !G.help;
  if (k === 'p' || k === 'escape') { if (G.state === 'flying') G.paused = !G.paused; }
  if (G.state === 'title' && (k === 'enter' || k === ' ')) startSortie(0);
  else if (G.state === 'flying' && !G.paused) {
    if (k === ' ') dropSack();
    if (k === 'f') tryRefuel();
    if (k === 'r') startSortie(G.sortieIndex);
  } else if (G.state === 'debrief' && (k === 'enter' || k === ' ')) advanceAfterDebrief();
  else if (G.state === 'refit' && ['1', '2', '3'].includes(k)) chooseRefit(Number(k) - 1);
  else if (G.state === 'campaignEnd' && k === 'enter') { resetCampaign(); }
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  if (G.state === 'title') startSortie(0);
  else if (G.state === 'debrief') advanceAfterDebrief();
  else if (G.state === 'campaignEnd') resetCampaign();
  else if (G.state === 'refit') {
    const i = Math.floor((mx - 190) / 310);
    if (i >= 0 && i < 3 && my > 300 && my < 520) chooseRefit(i);
  } else mouseSteer = { x: mx, y: my };
});
canvas.addEventListener('pointermove', (e) => {
  if (!mouseSteer) return;
  const r = canvas.getBoundingClientRect();
  mouseSteer = { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
});
addEventListener('pointerup', () => { mouseSteer = null; });

function resetCampaign() {
  G.score = 0; G.stamps = VILLAGES.map((name) => ({ name, done: false }));
  G.refits = { tank: 0, engine: 0 }; G.damageCarry = 0; G.state = 'title';
}

function dropSack() {
  if (G.sacks <= 0) { say('No sacks left — the rest goes by road.', 2); return; }
  G.sacks--;
  const wind = G.wind.sample(G.plane.z, G.time);
  const landing = simulateSack(G.plane, wind.cross);
  G.falling.push({ x0: G.plane.x, alt0: G.plane.alt, z0: G.plane.z, x1: landing.x, z1: landing.z, t: 0, dur: Math.max(0.6, landing.fallSeconds) });
  audio.drop();
  say('Sack away!', 1.2);
}

function tryRefuel() {
  const p = G.plane;
  const near = G.valley.villages.some((v) => Math.abs(v.z - p.z) < 110 && Math.abs(v.x - p.x) < 85);
  if (!near || p.alt > 80) { say('Refuel needs a village below 80 m. Get low over the lamps, then F.', 2.4, '#ffb59f'); return; }
  if (G.refuelCooldown > 0) { say('The village bowser is still trundling back.', 1.8); return; }
  p.fuel = Math.min(135, p.fuel + 45);
  G.score = Math.max(0, G.score - 150);
  G.refuelCooldown = 25;
  G.recorder.refuelled = true;
  say('Village refuel +45 fuel (−150 pts). The postmaster waves.', 2.6, '#b9e8c2');
  audio.stamp();
}

function advanceAfterDebrief() {
  if (G.sortieIndex >= SORTIES.length - 1) { G.state = 'campaignEnd'; return; }
  G.state = 'refit';
}

function chooseRefit(i) {
  const refit = REFITS[i];
  if (refit.id === 'tank') G.refits.tank++;
  if (refit.id === 'engine') G.refits.engine++;
  if (refit.id === 'repair') G.damageCarry = 0;
  startSortie(G.sortieIndex + 1);
}

// ---------- simulation ----------
function update(dt) {
  G.time += dt;
  if (G.state !== 'flying' || G.paused || shot) return;
  const p = G.plane, sortie = SORTIES[G.sortieIndex];
  const input = { pitch: 0, roll: 0, throttleDelta: 0 };
  if (keys['arrowup'] || keys['w']) input.pitch += 1;
  if (keys['arrowdown'] || keys['s']) input.pitch -= 1;
  if (keys['arrowleft'] || keys['a']) input.roll -= 1;
  if (keys['arrowright'] || keys['d']) input.roll += 1;
  if (keys['shift']) input.throttleDelta += 1;
  if (keys['control']) input.throttleDelta -= 1;
  if (mouseSteer) {
    input.roll = clamp((mouseSteer.x - W / 2) / 260, -1, 1);
    input.pitch = clamp((H * 0.42 - mouseSteer.y) / 220, -1, 1);
  }
  const wind = G.wind.sample(p.z, G.time);
  const prevZ = p.z;
  stepPlane(p, input, dt, wind);
  if (G.refits.engine) p.speed = Math.min(72, p.speed + dt * 1.5 * p.throttle * G.refits.engine);
  p.x = clamp(p.x, -210, 210);
  p.alt = Math.min(p.alt, 300);
  G.dayLeft -= dt;
  G.refuelCooldown = Math.max(0, G.refuelCooldown - dt);

  const rec = G.recorder;
  rec.minSpeed = Math.min(rec.minSpeed, p.speed);
  rec.minFuel = Math.min(rec.minFuel, p.fuel);
  rec.maxSink = Math.max(rec.maxSink, -p.vspeed);
  if (p.speed < STALL_SPEED) rec.stallSeconds += dt;

  // rings
  for (const ring of G.valley.rings) {
    if (ring.hit === null && prevZ < ring.z && p.z >= ring.z) {
      const offset = Math.hypot(p.x - ring.x, p.alt - ring.alt);
      const res = scoreRingPass(offset, ring.radius);
      ring.hit = res.hit; ring.label = res.label;
      if (res.hit) {
        rec.ringsHit++;
        const pts = Math.round(res.points * sortie.payMultiplier);
        G.score += pts;
        say(`Ring ${res.label} +${pts}`, 2.2, '#b9e8c2');
        audio.ring();
      } else { say('Missed the ring — that mail goes by road.', 2.2, '#ffb59f'); audio.horn(); }
    }
  }
  // falling sacks
  for (const s of G.falling) {
    s.t += dt;
    if (s.t >= s.dur && !s.scored) {
      s.scored = true;
      const t = G.valley.dropTarget;
      const dist = Math.hypot(s.x1 - t.x, s.z1 - t.z);
      const res = scoreMailDrop(dist);
      const pts = Math.round(res.points * sortie.payMultiplier);
      G.score += pts;
      rec.dropLabel = `${res.label} (${Math.round(dist)} m from the square)`;
      say(`Mail drop: ${res.label} +${pts}`, 2.8, res.points ? '#b9e8c2' : '#ffb59f');
      if (res.points) audio.stamp();
    }
  }
  G.falling = G.falling.filter((s) => s.t < s.dur + 0.4);

  // terrain contact
  const ground = groundHeight(p.x, p.z);
  if (p.alt <= ground + 1) { touchdown(ground); return; }
  if (ground > 0 && p.alt < ground + 7) { // scraping the terraces
    p.damage = Math.min(100, p.damage + dt * 26);
    G.shake = Math.min(1, G.shake + dt * 3);
    if (p.damage >= 100) { endSortie('crashed', null); return; }
  }
  if (p.z > VALLEY_LENGTH + 60) { endSortie('landed', gradeLanding({ sink: 2, offset: 99, speed: p.speed, rollDeg: 0, onStrip: false })); return; }
  if (G.dayLeft <= 0) { endSortie('dark', null); return; }

  const warn = evaluateWarnings(p, ground);
  G.hornTimer -= dt;
  if (warn.horn && G.hornTimer <= 0) { audio.horn(); G.hornTimer = 0.55; }
  updateCamera(G.cam, p, dt, Math.abs(wind.cross) > 6 ? 0.25 : 0);
  audio.update(p.throttle, p.speed, true);
}

function touchdown(ground) {
  const p = G.plane, strip = G.valley.strip;
  const onStrip = ground === 0 && p.z >= strip.z0 && p.z <= strip.z1 && Math.abs(p.x) <= strip.halfWidth + 6;
  const sink = Math.max(0, -p.vspeed);
  if (!onStrip && (sink > 6.5 || ground > 0)) { p.damage = 100; endSortie('crashed', null); return; }
  const landing = gradeLanding({
    sink, offset: p.x, speed: p.speed,
    rollDeg: p.roll * 180 / Math.PI, onStrip,
  });
  p.damage = Math.min(100, p.damage + landing.damage);
  if (p.damage >= 100) { endSortie('crashed', landing); return; }
  endSortie('landed', landing);
}

function endSortie(outcome, landing) {
  const p = G.plane, sortie = SORTIES[G.sortieIndex], rec = G.recorder;
  let landingPts = 0, timePts = 0;
  if (outcome === 'landed' && landing) {
    landingPts = Math.round(landing.score * sortie.payMultiplier);
    timePts = Math.max(0, Math.round(G.dayLeft)) * 2;
    G.score += landingPts + timePts;
    G.stamps[G.sortieIndex].done = true;
  }
  G.damageCarry = outcome === 'crashed' ? 65 : Math.round(p.damage);
  const report = investigate({
    outcome, minSpeed: rec.minSpeed, stallSeconds: rec.stallSeconds, minFuel: rec.minFuel,
    maxSink: rec.maxSink, damage: p.damage, ringsHit: rec.ringsHit, ringsTotal: sortie.rings,
    dropLabel: rec.dropLabel, landing, windNote: G.wind.describe(), refuelled: rec.refuelled,
  });
  G.debrief = { outcome, landing, report, landingPts, timePts };
  G.state = 'debrief';
  audio.update(0, 0, false);
  if (outcome === 'landed') audio.stamp(); else audio.thud();
}

// ---------- rendering ----------
const view = { cx: W / 2, horizon: 318, focal: 560 };

function render() {
  ctx.save();
  if (G.shake > 0.02) {
    ctx.translate((Math.random() - 0.5) * 9 * G.shake, (Math.random() - 0.5) * 7 * G.shake);
    G.shake *= 0.88;
  }
  drawScene();
  ctx.restore();
  if (G.state === 'title') drawTitle();
  else if (G.state === 'flying') { drawHud(); if (G.paused) overlayText('PAUSED', 'P to resume · R restart sortie'); }
  else if (G.state === 'debrief') drawDebriefScreen();
  else if (G.state === 'refit') drawRefit();
  else if (G.state === 'campaignEnd') drawCampaignEnd();
  if (G.help) drawHelp();
  if (shot === '3') drawGraderCard();
}

function drawScene() {
  const p = G.plane, cam = G.cam;
  view.horizon = 318 - (p ? p.pitch * 120 : 0) + (cam.roll * 30);
  // sky: indigo dawn to peach
  const sky = ctx.createLinearGradient(0, 0, 0, 430);
  sky.addColorStop(0, '#232946'); sky.addColorStop(0.45, '#5b4a72');
  sky.addColorStop(0.78, '#c96f4a'); sky.addColorStop(1, '#f2a65a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // fading stars
  ctx.fillStyle = 'rgba(255,244,214,0.7)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173) % W, sy = (i * 67) % 190;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 16;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // sun glow low on the right
  const sun = ctx.createRadialGradient(1010, 330, 8, 1010, 330, 330);
  sun.addColorStop(0, 'rgba(255,214,140,0.95)'); sun.addColorStop(0.18, 'rgba(255,170,90,0.55)');
  sun.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.arc(1010, 330, 34, 0, 7); ctx.fillStyle = '#ffd98a'; ctx.fill();

  drawMountains(cam, 0.16, 356, '#3d3a5e', 130, 11);
  drawMountains(cam, 0.34, 392, '#2e3a4a', 96, 23);
  drawGround(cam);
  if (p) drawPlaneShadow(cam, p);
  drawClouds(cam);
  drawObjects(cam);
  if (p) drawPlane(p);
}

function drawMountains(cam, parallax, baseY, color, amp, seedOff) {
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 32) {
    const wx = x + cam.x * parallax * 6;
    const y = baseY - (Math.sin(wx * 0.004 + seedOff) * 0.5 + 0.5) * amp
      - (Math.sin(wx * 0.013 + seedOff * 2) * 0.5 + 0.5) * amp * 0.45;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H); ctx.closePath();
  // Vertical gradient: warm dawn light on the ridge line, cooler and
  // hazier toward the base, so the two ranges separate in depth.
  const grad = ctx.createLinearGradient(0, baseY - amp * 1.45, 0, baseY + 90);
  grad.addColorStop(0, tint(color, 1.22, 0.55));
  grad.addColorStop(0.55, tint(color, 1, 0.1));
  grad.addColorStop(1, tint(color, 0.72, -0.35));
  ctx.fillStyle = grad; ctx.fill();
  // dawn rim light
  ctx.strokeStyle = 'rgba(255,180,110,0.5)'; ctx.lineWidth = 2; ctx.stroke();
}

const BANDS = [-340, -250, -196, -156, -122, -92, -66, -42, -20, 0, 20, 42, 66, 92, 122, 156, 196, 250, 340];
const TERRACE = ['#7fae56', '#a8b95a', '#d9b45c', '#6f9e52', '#c9a24e', '#8fb45e'];
const FIELD = ['#6f9e52', '#86ac54', '#c9a24e', '#7fae56', '#a8b95a', '#5f8f4c'];

function drawGround(cam) {
  const dzs = [];
  for (let dz = 980; dz > 14; dz *= 0.86) dzs.push(dz);
  dzs.push(12);
  for (let i = 0; i < dzs.length - 1; i++) {
    const dzFar = dzs[i], dzNear = dzs[i + 1];
    const zFar = cam.z + dzFar, zNear = cam.z + dzNear;
    const zBand = Math.floor(zFar / 90);
    for (let b = 0; b < BANDS.length - 1; b++) {
      const x0 = BANDS[b], x1 = BANDS[b + 1];
      const midX = (x0 + x1) / 2;
      const a = project(cam, view, x0, groundHeight(x0, zFar), zFar);
      const c = project(cam, view, x1, groundHeight(x1, zFar), zFar);
      const d = project(cam, view, x1, groundHeight(x1, zNear), zNear);
      const e = project(cam, view, x0, groundHeight(x0, zNear), zNear);
      if (!a || !c || !d || !e) continue;
      let color;
      if (Math.abs(midX) < 80) color = FIELD[Math.abs(b * 3 + zBand * 7) % FIELD.length];
      else if (Math.abs(midX) < 230) {
        const step = Math.floor((Math.abs(midX) - 78) / 22);
        color = TERRACE[Math.abs(step + zBand) % TERRACE.length];
      } else color = '#3d5a44';
      // Slope shading: brightness/tint from the facet's angle to the dawn
      // sun, laid as a gradient from the facet's high, far corner (ridge
      // highlight, most haze) to its low, near corner (clearer, a touch
      // darker) so each terrace reads as a lit surface, not a flat band.
      const light = facetLight(x0, x1, zNear, zFar);
      const outerFar = midX < 0 ? a : c;   // uphill corner, away from centre
      const innerNear = midX < 0 ? d : e;  // downhill corner, toward centre
      const sloped = Math.abs(light.slope) > 0.04;
      const g0 = sloped ? outerFar : { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
      const g1 = sloped ? innerNear : { x: (d.x + e.x) / 2, y: (d.y + e.y) / 2 };
      const grad = ctx.createLinearGradient(g0.x, g0.y, g1.x, g1.y);
      grad.addColorStop(0, fog(color, dzFar, { ...light, brightness: light.brightness * 1.1 }));
      grad.addColorStop(0.55, fog(color, (dzFar + dzNear) / 2, light));
      grad.addColorStop(1, fog(color, dzNear, { ...light, brightness: light.brightness * 0.96 }));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y);
      ctx.closePath(); ctx.fill();
      // Terrace contour: a faint line along the uphill edge, warm where the
      // wall catches the sun, cool where it turns away. These converging
      // contours are the strongest altitude cue in the valley.
      if (sloped && dzFar < 760) {
        const outerNear = midX < 0 ? e : d;
        ctx.strokeStyle = light.warmth >= 0
          ? `rgba(255,196,120,${0.2 * (1 - dzFar / 760)})`
          : `rgba(24,34,58,${0.22 * (1 - dzFar / 760)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(outerFar.x, outerFar.y); ctx.lineTo(outerNear.x, outerNear.y); ctx.stroke();
      }
    }
    // river ribbon
    ribbon(cam, zFar, zNear, riverCentre(zFar), riverCentre(zNear), 15, fog('#4a7fa5', dzFar));
    ribbon(cam, zFar, zNear, riverCentre(zFar), riverCentre(zNear), 7, fog('#7fb2cf', dzFar));
    // grass strip
    const strip = G.valley.strip;
    if (zFar > strip.z0 - 90 && zNear < strip.z1 + 40) {
      const lo = Math.max(zNear, strip.z0), hi = Math.min(zFar, strip.z1);
      if (hi > lo) {
        ribbon(cam, hi, lo, 0, 0, strip.halfWidth * 2 + 7, fog('#8a6f42', dzFar));
        ribbon(cam, hi, lo, 0, 0, strip.halfWidth * 2, fog('#ecd28e', dzFar));
        if (Math.floor(lo / 46) % 2 === 0) ribbon(cam, hi, lo, 0, 0, 1.8, fog('#fff6dd', dzFar));
      }
    }
    // drop target rings
    const t = G.valley.dropTarget;
    if (zNear < t.z && zFar >= t.z) drawGroundTarget(cam, t.x, t.z);
  }
}

function ribbon(cam, zFar, zNear, cxFar, cxNear, width, color) {
  const a = project(cam, view, cxFar - width / 2, 0, zFar);
  const b = project(cam, view, cxFar + width / 2, 0, zFar);
  const c = project(cam, view, cxNear + width / 2, 0, zNear);
  const d = project(cam, view, cxNear - width / 2, 0, zNear);
  if (!a || !b || !c || !d) return;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
}

function drawGroundTarget(cam, x, z) {
  const c = project(cam, view, x, 0, z);
  if (!c) return;
  for (const [r, col] of [[26, '#e0483c'], [18, '#fff6dd'], [10, '#e0483c']]) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r * c.scale, r * c.scale * 0.34, 0, 0, 7);
    ctx.fillStyle = col; ctx.fill();
  }
}

// Soft contact shadow on the ground below the plane. It is the pilot's
// altitude cue: dark and tight on final, small and faint at height, always
// thrown left of the plane because the dawn sun sits to the right. The
// shadow point is placed a little ahead of the plane so it stays in frame
// under the chase camera instead of dropping behind the instrument panel.
function drawPlaneShadow(cam, p) {
  const ground = groundHeight(p.x, p.z);
  const agl = Math.max(0, p.alt - ground);
  const ahead = 18 + agl * 1.35;
  const shadowX = p.x - agl * 0.35; // away from the sun, to the left
  const c = project(cam, view, shadowX, groundHeight(shadowX, p.z + ahead), p.z + ahead);
  if (!c) return;
  const halfWidth = clamp(19 - agl * 0.045, 11, 19) * c.scale;
  const alpha = clamp(0.38 - agl * 0.0024, 0.08, 0.38);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(p.roll * 0.45);
  ctx.scale(1, 0.3); // squash into a ground ellipse
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, halfWidth);
  grad.addColorStop(0, `rgba(26,22,38,${alpha})`);
  grad.addColorStop(0.62, `rgba(26,22,38,${alpha * 0.55})`);
  grad.addColorStop(1, 'rgba(26,22,38,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, halfWidth, 0, 7); ctx.fill();
  ctx.restore();
}

function drawClouds(cam) {
  for (const cl of G.valley.clouds) {
    const c = project(cam, view, cl.x, cl.alt, cl.z + Math.floor(cam.z / VALLEY_LENGTH) * 0);
    if (!c || c.dz > 1500) continue;
    const s = cl.s * c.scale * 26;
    ctx.fillStyle = 'rgba(255,214,190,0.75)';
    for (const [ox, oy, r] of [[-1, 0.1, 0.62], [0, -0.22, 0.85], [1, 0.08, 0.6], [0.4, 0.22, 0.55]]) {
      ctx.beginPath(); ctx.ellipse(c.x + ox * s, c.y + oy * s, r * s, r * s * 0.42, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,140,150,0.35)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y + s * 0.3, s * 1.25, s * 0.3, 0, 0, 7); ctx.fill();
  }
}

function drawObjects(cam) {
  const items = [];
  for (const tree of G.valley.trees) items.push({ z: tree.z, draw: () => drawTree(cam, tree) });
  for (const v of G.valley.villages) for (const h of v.houses) items.push({ z: h.z, draw: () => drawHouse(cam, h) });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) if (it.z > cam.z + 8 && it.z < cam.z + 1150) it.draw();
  // village name over the destination
  const dest = G.valley.villages[0];
  const dc = project(cam, view, dest.x, 68, dest.z);
  if (dc && dc.dz < 430 && G.state !== 'title') {
    ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,14,24,0.55)';
    const w = ctx.measureText(dest.name).width + 22;
    roundRect(ctx, dc.x - w / 2, dc.y - 24, w, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffe9bf'; ctx.fillText(dest.name, dc.x, dc.y - 3);
  }
  // rings, far to near
  const rings = [...G.valley.rings].sort((a, b) => b.z - a.z);
  const next = G.valley.rings.find((r) => r.hit === null);
  for (const ring of rings) drawRing(cam, ring, ring === next);
  // windsock at the strip threshold
  drawWindsock(cam);
  // falling sacks
  for (const s of G.falling) {
    const f = Math.min(1, s.t / s.dur);
    const x = s.x0 + (s.x1 - s.x0) * f, z = s.z0 + (s.z1 - s.z0) * f;
    const alt = s.alt0 * (1 - f * f);
    const c = project(cam, view, x, alt, z);
    if (!c) continue;
    const sz = Math.max(4, 2.2 * c.scale);
    ctx.fillStyle = '#a9743c'; roundRect(ctx, c.x - sz / 2, c.y - sz / 2, sz, sz * 0.85, 3); ctx.fill();
    ctx.strokeStyle = '#7c5226'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

function drawTree(cam, tree) {
  const ground = groundHeight(tree.x, tree.z);
  const c = project(cam, view, tree.x, ground, tree.z);
  if (!c) return;
  const h = 11 * tree.s * c.scale;
  if (h < 3) return;
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(c.x - h * 0.05, c.y - h * 0.3, h * 0.1, h * 0.3);
  ctx.fillStyle = tree.hue < 0.5 ? '#2e5d3a' : '#3c7048';
  for (let i = 0; i < 3; i++) {
    const w = h * (0.62 - i * 0.15), y = c.y - h * 0.25 - i * h * 0.26;
    ctx.beginPath(); ctx.moveTo(c.x - w / 2, y); ctx.lineTo(c.x + w / 2, y); ctx.lineTo(c.x, y - h * 0.42);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(cam, house) {
  const c = project(cam, view, house.x, 0, house.z);
  if (!c) return;
  const w = house.w * c.scale, h = house.h * c.scale;
  if (w < 2.5) return;
  ctx.fillStyle = '#e8dcc4';
  ctx.fillRect(c.x - w / 2, c.y - h, w, h);
  ctx.fillStyle = house.roof < 0.5 ? '#9c4a34' : '#7c4a3a';
  ctx.beginPath();
  ctx.moveTo(c.x - w * 0.62, c.y - h); ctx.lineTo(c.x + w * 0.62, c.y - h); ctx.lineTo(c.x, c.y - h * 1.55);
  ctx.closePath(); ctx.fill();
  if (house.lit && w > 7) {
    ctx.fillStyle = '#ffd98a';
    ctx.shadowColor = '#ffb13c'; ctx.shadowBlur = 7;
    ctx.fillRect(c.x - w * 0.28, c.y - h * 0.68, w * 0.2, h * 0.3);
    ctx.fillRect(c.x + w * 0.1, c.y - h * 0.68, w * 0.2, h * 0.3);
    ctx.shadowBlur = 0;
  }
}

function drawRing(cam, ring, isNext) {
  const c = project(cam, view, ring.x, ring.alt, ring.z);
  if (!c || c.dz > 1300) return;
  const r = ring.radius * c.scale;
  if (r < 4) return;
  const base = ring.hit === true ? '#57b06a' : ring.hit === false ? 'rgba(150,140,140,0.6)' : '#ff8c3b';
  if (isNext) { ctx.shadowColor = '#ffb13c'; ctx.shadowBlur = 26; }
  ctx.lineWidth = Math.max(3, r * 0.13);
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, i * Math.PI / 6, (i + 0.55) * Math.PI / 6);
    ctx.strokeStyle = i % 2 ? '#fff6dd' : base;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  if (isNext && r > 26 && G.state !== 'title') {
    ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9bf';
    ctx.fillText(`${Math.max(0, Math.round(c.dz - 46))} m`, c.x, c.y - r - 12);
  }
}

function drawWindsock(cam) {
  const strip = G.valley.strip;
  const base = project(cam, view, strip.halfWidth + 9, 0, strip.z0 + 26);
  if (!base || base.dz > 1100) return;
  const h = 13 * base.scale;
  ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = Math.max(1.5, base.scale * 0.4);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - h); ctx.stroke();
  const wind = G.wind.sample(strip.z0, G.time);
  const dir = wind.cross >= 0 ? 1 : -1;
  const len = Math.min(1, Math.abs(wind.cross) / 9) * 9 * base.scale + 2 * base.scale;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#fff6dd' : '#ff8c3b';
    const x0 = base.x + dir * len * i / 3, x1 = base.x + dir * len * (i + 1) / 3;
    const droop = (1 - Math.min(1, Math.abs(wind.cross) / 9)) * h * 0.34 * (i + 1) / 3;
    ctx.beginPath();
    ctx.moveTo(x0, base.y - h + droop * 0.6);
    ctx.lineTo(x1, base.y - h + droop);
    ctx.lineTo(x1, base.y - h + droop + base.scale * (2.6 - i * 0.6));
    ctx.lineTo(x0, base.y - h + droop * 0.6 + base.scale * (3 - i * 0.6));
    ctx.closePath(); ctx.fill();
  }
  // threshold piano keys
  for (let i = -2; i <= 2; i++) {
    const a = project(cam, view, i * 6 - 2, 0, strip.z0 + 14);
    const b = project(cam, view, i * 6 + 2, 0, strip.z0 + 14);
    const c2 = project(cam, view, i * 6 + 2, 0, strip.z0 + 2);
    const d2 = project(cam, view, i * 6 - 2, 0, strip.z0 + 2);
    if (a && b && c2 && d2) {
      ctx.fillStyle = '#fff6dd';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(d2.x, d2.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // threshold cones
  for (const cx of [-strip.halfWidth, strip.halfWidth]) {
    const c = project(cam, view, cx, 0, strip.z0);
    if (!c) continue;
    const s = 2.4 * c.scale;
    ctx.fillStyle = '#ff8c3b';
    ctx.beginPath(); ctx.moveTo(c.x - s / 2, c.y); ctx.lineTo(c.x + s / 2, c.y); ctx.lineTo(c.x, c.y - s);
    ctx.closePath(); ctx.fill();
  }
}

function drawPlane(p) {
  const cam = G.cam;
  const sx = W / 2 + (p.x - cam.x) * 4.2;
  const sy = H * 0.615 - p.pitch * 46 + Math.sin(G.time * 7) * 1.6 - (shot === '3' ? 52 : 0);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(p.roll * 0.82);
  const squash = 1 - Math.abs(p.pitch) * 0.22;
  ctx.scale(1, squash);
  // the aircraft, chase view (its ground shadow is drawn in drawPlaneShadow)
  // tailplane
  ctx.fillStyle = '#b23a2e';
  poly([[-80, 42], [80, 42], [62, 58], [-62, 58]]);
  // vertical fin
  ctx.fillStyle = '#c8452f';
  poly([[-7, 8], [7, 8], [5, -44], [-9, -38]]);
  ctx.fillStyle = '#fff6dd';
  ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✉', 0, -16);
  // main wing with dihedral
  const wingGrad = ctx.createLinearGradient(-215, 0, 215, 0);
  wingGrad.addColorStop(0, '#8c2f24'); wingGrad.addColorStop(0.5, '#d8543c'); wingGrad.addColorStop(1, '#8c2f24');
  ctx.fillStyle = wingGrad;
  poly([[-218, -6], [-52, 16], [52, 16], [218, -6], [218, 8], [52, 30], [-52, 30], [-218, 8]]);
  ctx.fillStyle = '#fff6dd';
  poly([[-218, -6], [-176, 0], [-176, 12], [-218, 8]]);
  poly([[218, -6], [176, 0], [176, 12], [218, 8]]);
  // wing struts
  ctx.strokeStyle = 'rgba(60,36,24,0.85)'; ctx.lineWidth = 4;
  line(-120, 12, -26, 52); line(120, 12, 26, 52);
  // fuselage
  const fus = ctx.createLinearGradient(0, -34, 0, 66);
  fus.addColorStop(0, '#f4e7cd'); fus.addColorStop(0.55, '#e2cda4'); fus.addColorStop(1, '#b99a68');
  ctx.fillStyle = fus;
  ctx.beginPath(); ctx.ellipse(0, 18, 34, 52, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // red cheatline + POST lettering
  ctx.fillStyle = '#c8452f';
  ctx.beginPath(); ctx.ellipse(0, 34, 33, 13, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#7c2a1e'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('POST', 0, 58);
  // canopy with pilot silhouette
  ctx.fillStyle = '#2c3e55';
  ctx.beginPath(); ctx.ellipse(0, -8, 19, 24, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(190,220,240,0.75)';
  ctx.beginPath(); ctx.ellipse(-6, -16, 8, 13, -0.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#1c2432';
  ctx.beginPath(); ctx.arc(0, -4, 8.5, 0, 7); ctx.fill();       // helmet
  ctx.fillStyle = '#e8dcc4'; ctx.fillRect(-9, -13, 18, 5);        // goggle strap
  // mail sacks strapped behind the cockpit
  ctx.fillStyle = '#a9743c';
  roundRect(ctx, -27, 40, 22, 18, 6); ctx.fill();
  roundRect(ctx, 6, 40, 22, 18, 6); ctx.fill();
  ctx.strokeStyle = '#7c5226'; ctx.lineWidth = 2;
  ctx.strokeRect(-27, 40, 22, 18); ctx.strokeRect(6, 40, 22, 18);
  // landing gear
  ctx.strokeStyle = '#3a3230'; ctx.lineWidth = 5;
  line(-16, 58, -34, 86); line(16, 58, 34, 86);
  for (const gx of [-38, 38]) {
    ctx.beginPath(); ctx.arc(gx, 92, 13, 0, 7); ctx.fillStyle = '#241f22'; ctx.fill();
    ctx.beginPath(); ctx.arc(gx, 92, 6, 0, 7); ctx.fillStyle = '#c9b48f'; ctx.fill();
  }
  // prop blur disc at the nose (top of frame, we see her from behind-above)
  const spin = G.time * (14 + p.throttle * 40);
  ctx.save(); ctx.translate(0, -52); ctx.scale(1, 0.36);
  ctx.beginPath(); ctx.arc(0, 0, 60, 0, 7);
  ctx.fillStyle = 'rgba(240,230,210,0.20)'; ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,210,0.4)'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = spin + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -58, Math.sin(a) * -58);
    ctx.lineTo(Math.cos(a) * 58, Math.sin(a) * 58);
    ctx.strokeStyle = 'rgba(70,48,30,0.65)'; ctx.lineWidth = 9; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -52, 9, 0, 7); ctx.fillStyle = '#8c2f24'; ctx.fill();
  ctx.restore();
}

function poly(points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath(); ctx.fill();
}
function line(x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }

// Apply slope lighting to a base colour: brightness scales it, warmth
// pushes sunlit facets toward amber and shaded facets toward cool blue.
function tint(hex, brightness, warmth = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) * brightness * (1 + 0.07 * warmth);
  const g = ((n >> 8) & 255) * brightness * (1 + 0.01 * warmth);
  const b = (n & 255) * brightness * (1 - 0.09 * warmth);
  const ch = (v) => Math.round(clamp(v, 0, 255));
  return `rgb(${ch(r)},${ch(g)},${ch(b)})`;
}

// Distance haze: an exponential falloff into the dawn peach, so the near
// valley stays crisp, the middle distance softens, and the far terraces
// melt into the light without washing out to a flat silhouette. The
// optional light argument carries facet slope shading through the haze.
function fog(hex, dz, light = null) {
  const f = 0.82 * (1 - Math.exp(-dz / 620));
  const m = light
    ? tint(hex, light.brightness, light.warmth).match(/\d+/g).map(Number)
    : [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const hr = 242, hg = 166, hb = 106; // dawn haze
  return `rgb(${Math.round(m[0] + (hr - m[0]) * f)},${Math.round(m[1] + (hg - m[1]) * f)},${Math.round(m[2] + (hb - m[2]) * f)})`;
}

// ---------- HUD & screens ----------
function objective() {
  const p = G.plane;
  const ring = G.valley.rings.find((r) => r.hit === null);
  if (ring) return { label: `Thread the ring`, dist: ring.z - p.z, x: ring.x };
  if (G.sacks > 0 && !G.recorder.dropLabel) return { label: `Drop the mail on ${SORTIES[G.sortieIndex].village}`, dist: G.valley.dropTarget.z - p.z, x: G.valley.dropTarget.x };
  return { label: 'Land on the grass strip', dist: G.valley.strip.z0 - p.z, x: 0 };
}

function drawHud() {
  const p = G.plane, sortie = SORTIES[G.sortieIndex];
  ctx.fillStyle = 'rgba(18,14,26,0.72)'; ctx.fillRect(0, 0, W, 52);
  ctx.fillStyle = '#c98f3d'; ctx.fillRect(0, 52, W, 2);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9bf';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(`✉ Sortie ${G.sortieIndex + 1}/6 · ${sortie.village}`, 22, 33);
  const obj = objective();
  ctx.textAlign = 'center'; ctx.font = '700 19px Georgia, serif'; ctx.fillStyle = '#ffd98a';
  const arrow = obj.x - p.x > 14 ? '▶' : obj.x - p.x < -14 ? '◀' : '▲';
  ctx.fillText(`${arrow} ${obj.label} · ${Math.max(0, Math.round(obj.dist))} m`, W / 2, 33);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffe9bf';
  const mm = Math.floor(Math.max(0, G.dayLeft) / 60), ss = Math.floor(Math.max(0, G.dayLeft) % 60);
  ctx.fillText(`Score ${G.score}   ☀ ${mm}:${String(ss).padStart(2, '0')}   Sacks ${G.sacks}`, W - 22, 33);
  // damage
  if (p.damage > 4) {
    ctx.textAlign = 'left'; ctx.font = '700 15px Georgia, serif';
    ctx.fillStyle = p.damage > 55 ? '#ff9a8f' : '#ffd98a';
    ctx.fillText(`⚠ Airframe damage ${Math.round(p.damage)}%`, 22, 80);
  }
  // messages
  ctx.textAlign = 'center';
  G.messages = G.messages.filter((m) => m.until > G.time);
  G.messages.forEach((m, i) => {
    ctx.font = '700 22px Georgia, serif';
    ctx.fillStyle = 'rgba(18,14,26,0.55)';
    const w = ctx.measureText(m.text).width + 34;
    roundRect(ctx, W / 2 - w / 2, 118 + i * 40, w, 34, 9); ctx.fill();
    ctx.fillStyle = m.color;
    ctx.fillText(m.text, W / 2, 141 + i * 40);
  });
  const warn = evaluateWarnings(p, groundHeight(p.x, p.z));
  drawPanel(ctx, W, H, p, warn, { big: shot === '3', windText: G.wind.describe() });
}

function drawGraderCard() {
  const p = G.plane;
  const live = gradeLanding({ sink: Math.max(0, -p.vspeed), offset: p.x, speed: p.speed, rollDeg: p.roll * 180 / Math.PI, onStrip: true });
  const x = W - 356, y = 76, w = 330, h = 238;
  ctx.fillStyle = 'rgba(246,236,215,0.96)'; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#b98d4f'; ctx.lineWidth = 3; roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 9); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#4a3418';
  ctx.font = '700 14px Georgia, serif'; ctx.fillText('LANDING GRADER — LIVE ON FINAL', x + 22, y + 34);
  ctx.font = '16px Georgia, serif';
  const rows = [
    [`Sink rate`, `${Math.max(0, -p.vspeed).toFixed(1)} m/s`, live.parts.sink / 400],
    [`Centreline`, `${Math.abs(p.x).toFixed(0)} m off`, live.parts.centreline / 250],
    [`Speed`, `${Math.round(p.speed)} m/s`, live.parts.speed / 200],
    [`Wings`, `${Math.abs(p.roll * 180 / Math.PI).toFixed(0)}° bank`, live.parts.wings / 150],
  ];
  rows.forEach((row, i) => {
    const ry = y + 66 + i * 36;
    ctx.fillStyle = '#4a3418'; ctx.fillText(row[0], x + 22, ry);
    ctx.fillStyle = 'rgba(120,90,40,0.18)'; ctx.fillRect(x + 128, ry - 12, 104, 13);
    ctx.fillStyle = '#b9772e'; ctx.fillRect(x + 128, ry - 12, 104 * clamp(row[2], 0, 1), 13);
    ctx.fillStyle = '#33240f'; ctx.font = '700 15px Georgia, serif'; ctx.fillText(row[1], x + 240, ry);
    ctx.font = '16px Georgia, serif';
  });
  ctx.font = '700 19px Georgia, serif'; ctx.fillStyle = '#33240f';
  ctx.fillText(`Touch down now: grade ${live.grade} · ${live.score} pts`, x + 22, y + h - 18);
}

function drawTitle() {
  const grad = ctx.createLinearGradient(0, 0, 760, 0);
  grad.addColorStop(0, 'rgba(16,12,26,0.88)'); grad.addColorStop(1, 'rgba(16,12,26,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 17px Georgia, serif';
  ctx.fillText('✉  VALLEY POSTAL AIR SERVICE', 64, 92);
  ctx.fillStyle = '#fff3da'; ctx.font = '700 96px Georgia, serif';
  ctx.fillText('DAWN POST', 60, 188);
  ctx.font = 'italic 24px Georgia, serif'; ctx.fillStyle = '#ffe0ae';
  wrapText(ctx, '6 sorties, 18 rings, 7 systems — thread the valley rings, drop the mail, and grease the grass strip before the light goes.', 64, 232, 560, 33);
  ctx.font = '18px Georgia, serif'; ctx.fillStyle = '#f3e6cf';
  const lines = [
    '↑↓ / W S pitch · ←→ / A D bank · hold mouse to steer',
    'Shift / Ctrl throttle · Space drop the sack · F village refuel',
    'P pause · R restart · M mute · H help',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 64, 352 + i * 30));
  // village stamps
  VILLAGES.forEach((name, i) => {
    const x = 64 + (i % 3) * 196, y = 462 + Math.floor(i / 3) * 52;
    ctx.strokeStyle = 'rgba(255,217,138,0.75)'; ctx.lineWidth = 2;
    roundRect(ctx, x, y, 182, 38, 8); ctx.stroke();
    ctx.fillStyle = '#ffe9bf'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(`${i + 1}. ${name.toUpperCase()}`, x + 91, y + 25);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 26px Georgia, serif';
  ctx.fillText('Press Enter or click to fly the first sortie', 64, 622);
  ctx.font = 'italic 16px Georgia, serif'; ctx.fillStyle = '#d8c9a8';
  ctx.fillText('Wind, stall, fuel, rings, drops, landing grades and the postmaster’s report — all simulated, all offline.', 64, 654);
}

function drawDebriefScreen() {
  const d = G.debrief, p = G.plane, sortie = SORTIES[G.sortieIndex];
  const landing = d.landing;
  drawDebrief(ctx, W, H, {
    title: d.outcome === 'crashed' ? `${sortie.village} — airframe lost`
      : d.outcome === 'dark' ? `${sortie.village} — dark caught you`
      : `${sortie.village} — mail delivered`,
    subtitle: `Sortie ${G.sortieIndex + 1} of 6 · ${G.wind.describe()} · score ${G.score}`,
    grade: landing ? landing.grade : '—',
    gradeColor: !landing ? '#8a7a5c' : landing.grade === 'S' ? '#2e7d46' : landing.grade === 'A' ? '#3c7d8c' : landing.grade === 'B' ? '#b9772e' : '#b23a2e',
    rows: landing && landing.parts ? [
      ['Sink rate', `${landing.parts.sink} / 400`, landing.parts.sink / 400],
      ['Centreline', `${landing.parts.centreline} / 250`, landing.parts.centreline / 250],
      ['Touchdown speed', `${landing.parts.speed} / 200`, landing.parts.speed / 200],
      ['Wings level', `${landing.parts.wings} / 150`, landing.parts.wings / 150],
    ] : [['Landing', 'no graded touchdown', 0], ['Airframe', `${Math.round(p.damage)}% damage`, 1 - p.damage / 100], ['Rings', `${G.recorder.ringsHit} / ${sortie.rings}`, G.recorder.ringsHit / sortie.rings], ['Fuel left', `${Math.round(p.fuel)}%`, p.fuel / 100]],
    dataLines: [
      `Rings threaded ${G.recorder.ringsHit}/${sortie.rings} · sacks left ${G.sacks}`,
      `Landing ${d.landingPts} pts · daylight bonus ${d.timePts} pts`,
      `Fuel ${Math.round(p.fuel)}% · damage ${Math.round(p.damage)}% · slowest ${Math.round(G.recorder.minSpeed)} m/s`,
      landing ? landing.notes[0] : 'The mechanic has been notified.',
    ],
    headline: d.report.headline,
    chain: d.report.chain,
    stamps: G.stamps,
    footer: G.sortieIndex >= 5 ? 'Enter — dawn campaign complete' : 'Enter — choose one refit, then fly on',
  });
}

function drawRefit() {
  ctx.fillStyle = 'rgba(16,12,26,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff3da';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText('One refit before the next sortie', W / 2, 170);
  ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = '#ffe0ae';
  ctx.fillText(`Next: ${SORTIES[G.sortieIndex + 1].village} — ${SORTIES[G.sortieIndex + 1].brief}`, W / 2, 212);
  ctx.fillText(`Airframe damage carried: ${G.damageCarry}% · score ${G.score}`, W / 2, 244);
  REFITS.forEach((refit, i) => {
    const x = 190 + i * 310, y = 300, w = 280, h = 220;
    ctx.fillStyle = '#f6ecd7'; roundRect(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = '#b98d4f'; ctx.lineWidth = 3; roundRect(ctx, x + 7, y + 7, w - 14, h - 14, 10); ctx.stroke();
    ctx.fillStyle = '#b9772e'; ctx.font = '700 40px Georgia, serif';
    ctx.fillText(String(i + 1), x + w / 2, y + 64);
    ctx.fillStyle = '#33240f'; ctx.font = '700 24px Georgia, serif';
    ctx.fillText(refit.name, x + w / 2, y + 108);
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#4a3418'; ctx.textAlign = 'left';
    wrapText(ctx, refit.detail, x + 26, y + 142, w - 52, 22);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 20px Georgia, serif';
  ctx.fillText('Press 1, 2 or 3 (or click a card)', W / 2, 586);
}

function drawCampaignEnd() {
  ctx.fillStyle = 'rgba(16,12,26,0.8)'; ctx.fillRect(0, 0, W, H);
  const delivered = G.stamps.filter((s) => s.done).length;
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff3da';
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('The valley has its mail', W / 2, 240);
  ctx.font = 'italic 24px Georgia, serif'; ctx.fillStyle = '#ffe0ae';
  ctx.fillText(`${delivered} of 6 villages served · final score ${G.score}`, W / 2, 296);
  ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#f3e6cf';
  ctx.fillText(delivered === 6 ? 'Every lamp in the valley is reading tonight. The postmaster is insufferable.'
    : 'Some mail went by road. The road is slower, but it has never stalled.', W / 2, 348);
  G.stamps.forEach((s, i) => {
    const x = W / 2 - 396 + i * 134;
    ctx.strokeStyle = s.done ? '#4fce6d' : 'rgba(255,217,138,0.5)'; ctx.lineWidth = 2;
    roundRect(ctx, x, 400, 124, 40, 8); ctx.stroke();
    ctx.fillStyle = s.done ? '#b9e8c2' : '#d8c9a8'; ctx.font = '700 13px Georgia, serif';
    ctx.fillText(`${s.done ? '✓ ' : ''}${s.name.toUpperCase()}`, x + 62, 425);
  });
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Enter — fly another dawn', W / 2, 530);
}

function overlayText(big, small) {
  ctx.fillStyle = 'rgba(16,12,26,0.62)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff3da';
  ctx.font = '700 56px Georgia, serif'; ctx.fillText(big, W / 2, 350);
  ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#ffe0ae'; ctx.fillText(small, W / 2, 396);
}

function drawHelp() {
  ctx.fillStyle = 'rgba(16,12,26,0.86)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff3da';
  ctx.font = '700 40px Georgia, serif'; ctx.fillText('How to fly the dawn post', 120, 110);
  ctx.font = '19px Georgia, serif'; ctx.fillStyle = '#f3e6cf';
  const lines = [
    'Pitch ↑↓ / W S · Bank ←→ / A D · Throttle Shift / Ctrl · or hold the mouse to steer.',
    'Space drops a mail sack — it keeps your speed and drifts with the wind, so lead the target.',
    'Thread all 3 rings, drop on the village square, then land on the mown grass strip.',
    'Slow flight stalls: below 26 m/s the wing lets go. Nose down, add power, trade height for speed.',
    'Crosswind gusts roll off the terraces — the windsock at the strip tells the truth.',
    'Fuel burns fastest at full throttle. Low over a village (under 80 m), press F to refuel for 150 pts.',
    'Landing is graded S/A/B/C on sink rate, centreline, speed and wings level. Hard arrivals bend the plane.',
    'Six sorties before dark; between them, refit one thing: tank, engine, or repairs.',
    'P pause · R restart sortie · M mute · H close help.',
  ];
  lines.forEach((l, i) => wrapText(ctx, l, 120, 168 + i * 52, 1040, 26));
}

// ---------- deterministic screenshot scenes ----------
function setupShot(n) {
  G.time = 12.4;
  if (n === '1') {
    startSortie(0);
    G.plane.x = 6; G.plane.alt = 104; G.plane.z = 860; G.plane.roll = 0.16; G.plane.pitch = 0.04;
    G.cam.x = G.plane.x - 40; G.cam.alt = G.plane.alt + 13; G.cam.z = G.plane.z - 46;
    G.state = 'title'; G.messages = [];
  } else if (n === '2') {
    startSortie(1);
    G.valley.rings[0].hit = true; G.recorder.ringsHit = 1;
    const ring = G.valley.rings[1];
    G.plane.x = ring.x - 23; G.plane.alt = ring.alt - 17; G.plane.z = ring.z - 185;
    G.plane.speed = 47; G.plane.throttle = 0.68; G.plane.roll = 0.14; G.plane.pitch = 0.03; G.plane.fuel = 76;
    G.cam.x = G.plane.x; G.cam.alt = G.plane.alt + 13; G.cam.z = G.plane.z - 46;
    G.score = 640; G.dayLeft = 168;
    G.messages = [{ text: 'Ring dead centre +500', until: 999, color: '#b9e8c2' }];
  } else if (n === '3') {
    startSortie(3);
    G.valley.rings.forEach((r) => { r.hit = true; });
    G.recorder.ringsHit = 3; G.recorder.dropLabel = 'in the village square';
    G.sacks = 1;
    G.plane.x = 5; G.plane.alt = 15; G.plane.z = G.valley.strip.z0 - 62;
    G.plane.speed = 31.5; G.plane.vspeed = -1.8; G.plane.throttle = 0.34;
    G.plane.roll = 0.1; G.plane.pitch = -0.05; G.plane.fuel = 41;
    G.cam.x = G.plane.x; G.cam.alt = G.plane.alt + 13; G.cam.z = G.plane.z - 46;
    G.score = 2140; G.dayLeft = 74;
    G.messages = [{ text: 'Crosswind gusting — crab into it', until: 999, color: '#ffd98a' }];
  } else if (n === '4') {
    startSortie(2);
    G.plane.x = 3; G.plane.alt = 96; G.plane.z = 1900; G.plane.roll = 0.1;
    G.cam.x = G.plane.x; G.cam.alt = G.plane.alt + 13; G.cam.z = G.plane.z - 46;
    G.score = 3260; G.sacks = 1; G.plane.fuel = 58;
    G.stamps[0].done = true; G.stamps[1].done = true; G.stamps[2].done = true;
    G.recorder = { minSpeed: 33, stallSeconds: 0, minFuel: 38, maxSink: 5.4, refuelled: false, dropLabel: 'doorstep delivery (9 m from the square)', ringsHit: 3 };
    const landing = gradeLanding({ sink: 1.1, offset: 3, speed: 35, rollDeg: 4, onStrip: true });
    const report = investigate({
      outcome: 'landed', minSpeed: 33, stallSeconds: 0, minFuel: 38, maxSink: 5.4,
      damage: 0, ringsHit: 3, ringsTotal: 3, dropLabel: G.recorder.dropLabel,
      landing, windNote: G.wind.describe(), refuelled: false,
    });
    G.debrief = { outcome: 'landed', landing, report, landingPts: landing.score, timePts: 148 };
    G.state = 'debrief'; G.messages = [];
  }
}

if (shot) setupShot(shot);
else { startSortie(0); G.state = 'title'; G.messages = []; }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
