// instrumentPanel: the lit cockpit strip along the bottom of the screen —
// airspeed, altimeter and compass as round gauges with real needles, throttle
// and fuel as bars, and the warning lamp stallWarning drives. Everything the
// pilot needs is readable at a glance, numbers included.

export function drawPanel(ctx, W, H, plane, warn, opts = {}) {
  const ph = opts.big ? 196 : 132;
  const y0 = H - ph;
  const grad = ctx.createLinearGradient(0, y0, 0, H);
  grad.addColorStop(0, 'rgba(24,20,28,0.88)');
  grad.addColorStop(1, 'rgba(10,9,14,0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y0, W, ph);
  ctx.fillStyle = '#c98f3d';
  ctx.fillRect(0, y0, W, 3);
  // rivets
  ctx.fillStyle = 'rgba(255,220,170,0.35)';
  for (let x = 18; x < W; x += 46) { ctx.beginPath(); ctx.arc(x, y0 + 11, 2.2, 0, 7); ctx.fill(); }

  const cy = y0 + ph / 2 + 4;
  const r = opts.big ? 74 : 50;
  const speedKt = plane.speed * 1.94;
  gauge(ctx, W * 0.30, cy, r, 'AIRSPEED', 'kt', speedKt, 0, 140, Math.round(speedKt),
    [[0, 50, '#e0483c'], [50, 62, '#e8b13c'], [62, 140, '#57b06a']]);
  gauge(ctx, W * 0.50, cy, r, 'ALTITUDE', 'm', plane.alt, 0, 260, Math.round(plane.alt),
    [[0, 40, '#e8b13c'], [40, 260, '#57b06a']]);
  compass(ctx, W * 0.70, cy, r, plane.heading);

  // vertical speed + throttle + fuel on the left, warnings on the right
  bar(ctx, 36, cy - r + 6, 150, 'THROTTLE', plane.throttle, '#e8a13c', `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, 36, cy - r + 40, 150, 'FUEL', plane.fuel / 100, plane.fuel < 18 ? '#e0483c' : '#57b06a', `${Math.round(plane.fuel)}%`);
  const vs = plane.vspeed;
  ctx.fillStyle = '#f3e6cf'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(`VERTICAL  ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`, 36, H - 30);
  ctx.fillStyle = vs < -6 ? '#ff7a6b' : '#9fd8a8';
  ctx.fillText(vs < -6 ? '▼ sinking fast' : vs > 2 ? '▲ climbing' : '— level', 36, H - 10);

  const lx = W - 196;
  const lampColor = warn.lamp === 'red' ? '#ff4438' : warn.lamp === 'amber' ? '#ffb13c' : '#4fce6d';
  ctx.beginPath(); ctx.arc(lx, cy - r + 18, 13, 0, 7);
  ctx.fillStyle = lampColor; ctx.shadowColor = lampColor; ctx.shadowBlur = warn.lamp === 'green' ? 4 : 18;
  ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#f3e6cf'; ctx.font = '700 14px Georgia, serif';
  ctx.fillText(warn.lamp === 'green' ? 'ALL CLEAR' : warn.lamp.toUpperCase(), lx + 22, cy - r + 23);
  ctx.font = '15px Georgia, serif'; ctx.fillStyle = warn.lamp === 'red' ? '#ff9a8f' : '#f3e6cf';
  wrapText(ctx, warn.message || 'Wings happy. Mail secure.', lx - 6, cy - r + 52, 196, 19);
  if (opts.windText) {
    ctx.fillStyle = '#bcd3e8'; ctx.font = 'italic 12.5px Georgia, serif';
    ctx.fillText(opts.windText, W - 232, H - 12);
  }
}

function gauge(ctx, cx, cy, r, label, unit, value, min, max, shown, bands) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = '#17141d'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#c98f3d'; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (const [lo, hi, color] of bands) {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, a0 + (a1 - a0) * (lo - min) / (max - min), a0 + (a1 - a0) * (hi - min) / (max - min));
    ctx.lineWidth = 6; ctx.strokeStyle = color; ctx.stroke();
  }
  ctx.fillStyle = '#f3e6cf'; ctx.textAlign = 'center';
  for (let i = 1; i < 4; i++) {
    const a = a0 + (a1 - a0) * i / 4;
    const v = Math.round(min + (max - min) * i / 4);
    ctx.font = `${Math.max(11, r * 0.24)}px Georgia, serif`;
    ctx.fillText(String(v), cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22) + 4);
  }
  const a = a0 + (a1 - a0) * Math.max(0, Math.min(1, (value - min) / (max - min)));
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffd98a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fillStyle = '#c98f3d'; ctx.fill();
  ctx.fillStyle = '#f3e6cf'; ctx.font = `700 ${Math.max(13, r * 0.3)}px Georgia, serif`;
  ctx.fillText(`${shown} ${unit}`, cx, cy + r * 0.44);
  ctx.font = `700 ${Math.max(10, r * 0.19)}px Georgia, serif`; ctx.fillStyle = '#c9b48f';
  ctx.fillText(label, cx, cy + r * 0.84);
}

function compass(ctx, cx, cy, r, headingRad) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = '#17141d'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#c98f3d'; ctx.stroke();
  const deg = Math.round(((headingRad * 180 / Math.PI) + 360) % 360);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-headingRad);
  ctx.textAlign = 'center';
  const points = [['N', 0, '#ff7a6b'], ['E', 90, '#f3e6cf'], ['S', 180, '#f3e6cf'], ['W', 270, '#f3e6cf']];
  for (const [t, d, c] of points) {
    const a = d * Math.PI / 180 - Math.PI / 2;
    ctx.fillStyle = c; ctx.font = `700 ${Math.max(14, r * 0.34)}px Georgia, serif`;
    const lr = t === 'S' ? r - 31 : r - 24;
    ctx.fillText(t, Math.cos(a) * lr, Math.sin(a) * lr + 6);
  }
  for (let d = 0; d < 360; d += 30) {
    const a = d * Math.PI / 180 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 9), Math.sin(a) * (r - 9));
    ctx.lineTo(Math.cos(a) * (r - 15), Math.sin(a) * (r - 15));
    ctx.lineWidth = 2; ctx.strokeStyle = '#c9b48f'; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(cx, cy - r + 4); ctx.lineTo(cx - 7, cy - r + 18); ctx.lineTo(cx + 7, cy - r + 18);
  ctx.closePath(); ctx.fillStyle = '#ffd98a'; ctx.fill();
  ctx.fillStyle = '#f3e6cf'; ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(13, r * 0.3)}px Georgia, serif`;
  ctx.fillText(`${String(deg).padStart(3, '0')}°`, cx, cy + r * 0.44);
  ctx.font = `700 ${Math.max(10, r * 0.19)}px Georgia, serif`; ctx.fillStyle = '#c9b48f';
  ctx.fillText('HEADING', cx, cy + r * 0.88);
}

function bar(ctx, x, y, w, label, frac, color, shown) {
  ctx.fillStyle = '#c9b48f'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y + 6, w, 13);
  ctx.fillStyle = color; ctx.fillRect(x, y + 6, w * Math.max(0, Math.min(1, frac)), 13);
  ctx.strokeStyle = 'rgba(255,220,170,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(x, y + 6, w, 13);
  ctx.fillStyle = '#f3e6cf'; ctx.font = '700 14px Georgia, serif';
  ctx.fillText(shown, x + w + 9, y + 17);
}

export function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = String(text).split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lineH; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
