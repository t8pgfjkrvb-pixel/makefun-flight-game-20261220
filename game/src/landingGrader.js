// landingGrader: the grass strip keeps receipts. Sink rate, centreline, speed
// and wing level at touchdown become a grade from S (butter) to C (the village
// heard that one), plus the damage the airframe takes home.

export function gradeLanding(touch) {
  // touch: { sink: m/s downward positive, offset: m from centreline,
  //          speed: m/s, rollDeg, onStrip: bool, headingDeg }
  if (!touch.onStrip) {
    return { grade: '—', score: 0, damage: 55, verdict: 'off the strip',
      notes: ['Touched down outside the mown strip.'] };
  }
  const sinkPts = scoreBand(touch.sink, [[0.8, 400], [1.6, 340], [2.6, 250], [4, 140], [6, 40]]);
  const linePts = scoreBand(Math.abs(touch.offset), [[2, 250], [5, 210], [9, 150], [13, 80]]);
  const speedPts = scoreBand(Math.abs(touch.speed - 34), [[3, 200], [7, 160], [12, 100], [18, 40]]);
  const wingPts = scoreBand(Math.abs(touch.rollDeg), [[3, 150], [8, 115], [15, 60], [25, 15]]);
  const score = sinkPts + linePts + speedPts + wingPts;
  const grade = score >= 880 ? 'S' : score >= 720 ? 'A' : score >= 520 ? 'B' : 'C';
  const damage = touch.sink > 6 ? 70 : touch.sink > 4 ? 38 : touch.sink > 2.6 ? 16
    : Math.abs(touch.rollDeg) > 18 ? 22 : Math.abs(touch.offset) > 12 ? 12 : 0;
  const notes = [];
  notes.push(touch.sink <= 1.2 ? 'Feathered it on — barely a bump.'
    : touch.sink <= 2.6 ? 'Firm arrival, gear took it well.'
    : touch.sink <= 4.5 ? 'Dropped it in; the mail sacks complained.'
    : 'Arrived like a dropped piano.');
  notes.push(Math.abs(touch.offset) <= 3 ? 'Dead on the centreline.'
    : Math.abs(touch.offset) <= 9 ? 'A little wide of the mown line.'
    : 'Nearly collected a marker cone.');
  notes.push(touch.speed > 46 ? 'Fast over the fence — floated long.'
    : touch.speed < 29 ? 'Slow and mushy on short final.' : 'Speed nailed at 34 m/s target.');
  if (Math.abs(touch.rollDeg) > 12) notes.push('One wing low at touchdown.');
  const verdict = { S: 'butter landing', A: 'a landing to sign', B: 'down safe', C: 'the village heard that one' }[grade];
  return { grade, score, damage, verdict, notes,
    parts: { sink: sinkPts, centreline: linePts, speed: speedPts, wings: wingPts } };
}

function scoreBand(value, bands) {
  for (const [limit, pts] of bands) if (value <= limit) return pts;
  return 0;
}
