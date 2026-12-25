import { BWF } from '../config/constants.js';

/**
 * Render crisp top-down BWF Court Shot Heatmap Canvas for match summaries.
 * Shows every landed shot: emerald = player winner, gold = smash, red = out/error, blue = opponent winner.
 */
export function renderShotHeatmap(canvas, shots = []) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Outer apron
  ctx.fillStyle = '#0a1622';
  ctx.fillRect(0, 0, w, h);

  const padX = 26;
  const padY = 18;
  const cw = w - padX * 2;
  const ch = h - padY * 2;
  const mapX = x => padX + ((x / BWF.DOUBLES_W) + 0.5) * cw;
  const mapY = z => padY + ((z / BWF.COURT_L) + 0.5) * ch;

  // Court surface
  ctx.fillStyle = '#125c42';
  ctx.fillRect(padX, padY, cw, ch);

  // Subtle zone split tint (opponent top, player bottom)
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(padX, padY, cw, ch * 0.5);

  // BWF Painted Lines
  ctx.strokeStyle = 'rgba(248,250,252,0.85)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(padX, padY, cw, ch);

  const line = (x1, z1, x2, z2) => {
    ctx.beginPath(); ctx.moveTo(mapX(x1), mapY(z1)); ctx.lineTo(mapX(x2), mapY(z2)); ctx.stroke();
  };
  line(-BWF.SINGLES_HALF_W, -BWF.HALF_L, -BWF.SINGLES_HALF_W, BWF.HALF_L);
  line(BWF.SINGLES_HALF_W, -BWF.HALF_L, BWF.SINGLES_HALF_W, BWF.HALF_L);
  line(-BWF.DOUBLES_HALF_W, -BWF.SHORT_SERVICE, BWF.DOUBLES_HALF_W, -BWF.SHORT_SERVICE);
  line(-BWF.DOUBLES_HALF_W, BWF.SHORT_SERVICE, BWF.DOUBLES_HALF_W, BWF.SHORT_SERVICE);
  line(0, -BWF.HALF_L, 0, -BWF.SHORT_SERVICE);
  line(0, BWF.SHORT_SERVICE, 0, BWF.HALF_L);

  // Net line
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 3]);
  line(-BWF.DOUBLES_HALF_W - 0.15, 0, BWF.DOUBLES_HALF_W + 0.15, 0);
  ctx.setLineDash([]);

  // Labels
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '700 9px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('對手場地 OPPONENT', w / 2, padY - 5);
  ctx.fillText('我方場地 YOU', w / 2, h - 5);

  // Plot shots
  shots.forEach(sh => {
    const px = Math.max(8, Math.min(w - 8, mapX(sh.x)));
    const py = Math.max(8, Math.min(h - 8, mapY(sh.z)));
    let col = '#34d399';
    if (sh.type === 'smash' || sh.type === 'kill') col = '#fbbf24';
    if (sh.winner === 'ai' && sh.z < 0) col = '#ef4444';
    else if (sh.winner === 'ai') col = '#60a5fa';
    else if (sh.winner === 'player' && sh.z > 0) col = '#94a3b8';

    // Soft glow halo
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fillStyle = col + '33';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  if (shots.length === 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.fillText('本場尚無落點紀錄', w / 2, h / 2 + 16);
  }
}
