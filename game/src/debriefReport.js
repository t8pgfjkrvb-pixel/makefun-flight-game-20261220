// debriefReport: the postmaster's stamped report card after every sortie —
// landing grade big enough to frame, the four graded parts, flight data, the
// crash investigator's cause chain, and the six village stamps of the campaign.

import { wrapText } from './instrumentPanel.js';

export function drawDebrief(ctx, W, H, data) {
  // dim the dawn behind the paperwork
  ctx.fillStyle = 'rgba(16,12,22,0.55)'; ctx.fillRect(0, 0, W, H);
  const cw = 860, ch = 600, x = (W - cw) / 2, y = (H - ch) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#f6ecd7'; roundRect(ctx, x, y, cw, ch, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#b98d4f'; ctx.lineWidth = 3; roundRect(ctx, x + 10, y + 10, cw - 20, ch - 20, 10); ctx.stroke();

  ctx.textAlign = 'left'; ctx.fillStyle = '#4a3418';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('VALLEY POSTAL AIR SERVICE · SORTIE REPORT', x + 42, y + 48);
  ctx.font = '700 34px Georgia, serif'; ctx.fillStyle = '#33240f';
  ctx.fillText(data.title, x + 42, y + 90);
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#6d5433';
  ctx.fillText(data.subtitle, x + 42, y + 118);

  // the grade stamp
  const gx = x + cw - 150, gy = y + 108;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(-0.1);
  ctx.strokeStyle = data.gradeColor; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 52, 0, 7); ctx.stroke();
  ctx.fillStyle = data.gradeColor; ctx.textAlign = 'center';
  ctx.font = '700 64px Georgia, serif'; ctx.fillText(data.grade, 0, 14);
  ctx.font = '700 13px Georgia, serif'; ctx.fillText('LANDING', 0, 38);
  ctx.restore();

  // graded parts table
  ctx.textAlign = 'left'; ctx.fillStyle = '#33240f';
  ctx.font = '700 17px Georgia, serif'; ctx.fillText('LANDING GRADER', x + 42, y + 160);
  const rows = data.rows;
  rows.forEach((row, i) => {
    const ry = y + 188 + i * 34;
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#4a3418';
    ctx.fillText(row[0], x + 42, ry);
    ctx.fillStyle = 'rgba(120,90,40,0.18)'; ctx.fillRect(x + 250, ry - 13, 240, 15);
    ctx.fillStyle = '#b9772e'; ctx.fillRect(x + 250, ry - 13, 240 * Math.max(0, Math.min(1, row[2])), 15);
    ctx.fillStyle = '#33240f'; ctx.font = '700 16px Georgia, serif';
    ctx.fillText(row[1], x + 506, ry);
  });

  ctx.font = '700 17px Georgia, serif'; ctx.fillText('FLIGHT DATA', x + 42, y + 340);
  ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#4a3418';
  data.dataLines.forEach((line, i) => ctx.fillText(line, x + 42, y + 368 + i * 26));

  ctx.font = '700 17px Georgia, serif'; ctx.fillStyle = '#33240f';
  ctx.fillText(data.headline, x + 470, y + 340);
  ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#4a3418';
  let cy = y + 368;
  for (const item of data.chain.slice(0, 4)) {
    ctx.fillText('•', x + 470, cy);
    cy = wrapText(ctx, item, x + 490, cy, 320, 20) + 24;
    if (cy > y + 500) break;
  }

  // campaign stamps
  ctx.font = '700 14px Georgia, serif'; ctx.fillStyle = '#6d5433';
  ctx.fillText('DAWN CAMPAIGN', x + 42, y + ch - 62);
  data.stamps.forEach((s, i) => {
    const sx = x + 42 + i * 132, sy = y + ch - 48;
    ctx.strokeStyle = s.done ? '#2e7d46' : 'rgba(120,90,40,0.4)'; ctx.lineWidth = 2;
    roundRect(ctx, sx, sy, 120, 30, 6); ctx.stroke();
    ctx.fillStyle = s.done ? '#2e7d46' : '#9a855f';
    ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(`${s.done ? '✓ ' : ''}${s.name.toUpperCase()}`, sx + 60, sy + 20);
    ctx.textAlign = 'left';
  });
  if (data.footer) {
    ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
    const fw = ctx.measureText(data.footer).width + 40;
    ctx.fillStyle = 'rgba(18,14,26,0.78)';
    roundRect(ctx, W / 2 - fw / 2, H - 42, fw, 34, 9); ctx.fill();
    ctx.fillStyle = '#ffe9bf';
    ctx.fillText(data.footer, W / 2, H - 19);
    ctx.textAlign = 'left';
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
