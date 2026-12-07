// whiteboard.js — a small whiteboard on the left wall, under the pull-up bar, with my BabyLM
// idea scribbled in marker: the training objective, a loss curve and the reweighting rule.
// Click it to jump to the research section.
import * as THREE from 'three';
import { ROOM, INK } from '../kit.js';

export function buildWhiteboard({ scene, box, cyl, grad, canvasTex, clickable }) {
  const W = 1.05, H = 0.72;
  const wb = new THREE.Group();
  wb.position.set(ROOM.leftWall + 0.02, 1.36, -0.63);
  wb.rotation.y = Math.PI / 2; // face into the room
  scene.add(wb);

  // aluminium frame, the board, and a marker tray with two markers
  box(W + 0.04, H + 0.04, 0.02, '#c9ccd6', [0, 0, 0], wb, 0.006);
  const tex = canvasTex(512, 350, () => {});
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshToonMaterial({ map: tex, gradientMap: grad }));
  board.position.z = 0.0105;
  wb.add(board);
  box(W * 0.6, 0.016, 0.05, '#c9ccd6', [0, -H / 2 - 0.02, 0.025], wb, 0.004);
  [['#2f5fbf', -0.06], ['#d64545', 0.05]].forEach(([c, x]) => {
    const m = cyl(0.008, 0.008, 0.09, c, [x, -H / 2 - 0.004, 0.03], wb, 0.003, 12);
    m.rotation.z = Math.PI / 2;
  });

  const goResearch = () => document.getElementById('research')?.scrollIntoView({ behavior: 'smooth' });
  wb.traverse((o) => o.isMesh && clickable(o, 'see my research ↓', goResearch));

  return { redraw() { tex.userData.redraw(drawBoard); } };
}

function drawBoard(ctx, w, h) {
  ctx.fillStyle = '#fbfbf8';
  ctx.fillRect(0, 0, w, h);
  const hand = (size) => `600 ${size}px Caveat, cursive`;
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#2f5fbf';
  ctx.font = hand(40);
  ctx.fillText('babyLM ideas ✦', 26, 52);
  ctx.font = hand(36);
  ctx.fillText('L = CE + λ·KL(p ‖ p_ema)', 26, 108);

  // wᵢ ∝ lossᵢ, with the subscripts drawn small and low by hand
  ctx.fillStyle = '#2e8a57';
  let x = 26;
  for (const [t, sub] of [['w', 0], ['i', 1], [' ∝ loss', 0], ['i', 1]]) {
    ctx.font = hand(sub ? 22 : 34);
    ctx.fillText(t, x, 168 + (sub ? 8 : 0));
    x += ctx.measureText(t).width + (sub ? 2 : 0);
  }
  ctx.fillStyle = INK;
  ctx.font = hand(26);
  ctx.fillText('← no teacher, no extra data!', 150, 168);

  // a little loss curve: axes, a falling line, and the word budget
  const ox = 40, oy = 318, ax = 250, ay = 128;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ox, oy - ay); ctx.lineTo(ox, oy); ctx.lineTo(ox + ax, oy); ctx.stroke();
  ctx.strokeStyle = '#d64545';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = oy - 18 - (ay - 30) * Math.exp(-4 * t) + Math.sin(i * 1.7) * 3;
    i ? ctx.lineTo(ox + 6 + t * (ax - 16), y) : ctx.moveTo(ox + 6, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#d64545';
  ctx.font = hand(28);
  ctx.fillText('loss', ox + 8, oy - ay + 6);
  ctx.fillStyle = INK;
  ctx.font = hand(24);
  ctx.fillText('steps →', ox + ax - 70, oy + 26);

  ctx.strokeStyle = '#2f5fbf';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.moveTo(ox + ax - 20, oy - ay); ctx.lineTo(ox + ax - 20, oy); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#2f5fbf';
  ctx.font = hand(30);
  ctx.fillText('≤ 100M words', 318, 236);
  ctx.font = hand(26);
  ctx.fillText('(a 13-year-old’s worth)', 300, 270);
}
