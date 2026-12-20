// stallWarning: watches airspeed against the stall and the ground against the
// belly. Two lamps and a horn the pilot can actually use: amber when the margin
// is thin, red when the wing has let go or the terraces are coming up fast.

import { STALL_SPEED } from './flightModel.js';

export function evaluateWarnings(plane, groundAlt = 0) {
  const margin = plane.speed - STALL_SPEED;
  const agl = plane.alt - groundAlt;
  const stall = margin <= 0 ? 'stall' : margin < 6 ? 'near' : 'ok';
  const terrain = agl < 26 && plane.vspeed < -4 ? 'pull-up'
    : agl < 45 && plane.vspeed < -7 ? 'sink' : 'ok';
  const fuel = plane.fuel <= 0 ? 'empty' : plane.fuel < 18 ? 'low' : 'ok';
  return {
    stall, terrain, fuel,
    margin: Math.round(margin * 1.94), // knots of margin, for the HUD
    horn: stall === 'stall' || terrain === 'pull-up',
    lamp: stall === 'stall' || terrain === 'pull-up' ? 'red'
      : stall === 'near' || terrain === 'sink' || fuel !== 'ok' ? 'amber' : 'green',
    message: stall === 'stall' ? 'STALL — nose down, add power'
      : terrain === 'pull-up' ? 'TERRAIN — pull up'
      : stall === 'near' ? 'airspeed low'
      : terrain === 'sink' ? 'sink rate high'
      : fuel === 'empty' ? 'tank dry — glide to the strip'
      : fuel === 'low' ? 'fuel low — village refuel below 80 m (F)'
      : '',
  };
}
