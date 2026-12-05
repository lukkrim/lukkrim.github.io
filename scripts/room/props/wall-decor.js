// wall-decor.js — things on the back wall: cork board with sticky notes, the
// Brooklyn → San Diego poster, and the string lights along the top.
import * as THREE from 'three';
import { INK, ROOM } from '../kit.js';

export function buildCorkBoard({ scene, box, sphere, canvasTex, grad, clickable }) {
  const board = new THREE.Group();
  board.position.set(0.62, 1.62, ROOM.wz + 0.07);
  scene.add(board);
  box(0.86, 0.6, 0.025, '#c9a06b', [0, 0, 0], board);
  const noteData = [
    ['#ffe27a', ['train', 'BabyLM', '<100M words!'], -0.27, 0.12, 0.08],
    ['#ffb3c7', ['CSE 120', 'pset due', 'fri'], 0.02, 0.13, -0.06],
    ['#9fead0', ['ping pong', '@ 6pm 🏓'], 0.28, 0.1, 0.1],
    ['#cfc6ff', ['drink', 'water :)'], -0.2, -0.15, -0.1],
    ['#ffe27a', ['ship', 'samson.dev'], 0.13, -0.14, 0.05],
  ];
  const notes = [];
  noteData.forEach(([c, lines, x, y, r]) => {
    const tex = canvasTex(256, 256, () => {});
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshToonMaterial({ map: tex, gradientMap: grad }));
    n.position.set(x, y, 0.015);
    n.rotation.z = r;
    board.add(n);
    sphere(0.012, '#e63946', [x, y + 0.08, 0.03], board, 0.003); // pin
    notes.push({ tex, c, lines });
  });
  // the board is where projects get pinned up, so clicking it jumps to "Things I made"
  board.traverse((o) => o.isMesh && clickable(o, 'see what i made ↓', () =>
    document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' })));
  return {
    redraw() { notes.forEach((n) => n.tex.userData.redraw((ctx, w, h) => drawNote(ctx, w, h, n.c, n.lines))); },
  };
}

export function buildPoster({ scene, add, box, canvasTex, grad }) {
  const posterTex = canvasTex(512, 720, () => {});
  const poster = add(new THREE.PlaneGeometry(0.62, 0.87), new THREE.MeshToonMaterial({ map: posterTex, gradientMap: grad }), [-2.45, 1.95, ROOM.wz + 0.07], scene, 0);
  poster.rotation.z = 0.03;
  box(0.66, 0.91, 0.01, INK, [-2.45, 1.95, ROOM.wz + 0.064], scene, 0).rotation.z = 0.03;
  return {
    redraw() { posterTex.userData.redraw(drawPoster); },
  };
}

export function buildStringLights({ scene }) {
  const fairy = [];
  const fairyColors = ['#ffd27a', '#ff9fb2', '#9fead0', '#cfc6ff'];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = -3.1 + t * 6.2;
    const y = 3.35 - Math.sin(t * Math.PI * 3) ** 2 * 0.22 - 0.05;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: fairyColors[i % 4] }));
    m.position.set(x, y, ROOM.wz + 0.1);
    m.userData.base = new THREE.Color(fairyColors[i % 4]);
    m.userData.phase = Math.random() * Math.PI * 2;
    scene.add(m);
    fairy.push(m);
  }
  const wireCurve = new THREE.CatmullRomCurve3(fairy.map((f) => f.position.clone().add(new THREE.Vector3(0, 0.035, 0))));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 120, 0.004, 4), new THREE.MeshBasicMaterial({ color: '#1e1c3a' })));
  let level = 1; // the lights look dimmer in daylight
  return {
    setLook(l) { level = l.fairy; },
    update(dt, time) {
      fairy.forEach((f) => {
        const k = (0.65 + 0.35 * Math.sin(time * 1.4 + f.userData.phase)) * level;
        f.material.color.copy(f.userData.base).multiplyScalar(k);
      });
    },
  };
}

function drawNote(ctx, w, h, c, lines) {
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, 0, w, 36);
  ctx.fillStyle = '#26213f';
  ctx.textAlign = 'center';
  ctx.font = '54px Caveat, cursive';
  lines.forEach((l, i) => ctx.fillText(l, w / 2, 100 + i * 56 - (lines.length - 2) * 20));
}

function drawPoster(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ff9f68');
  g.addColorStop(0.6, '#ff6f91');
  g.addColorStop(1, '#845ec2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(w / 2, 300, 150, 0, Math.PI * 2);
  ctx.fill();
  // stripes through the sun
  ctx.fillStyle = '#ff6f91';
  for (let i = 0; i < 5; i++) ctx.fillRect(0, 330 + i * 26, w, 6 + i * 3);
  // skyline
  ctx.fillStyle = '#2b2350';
  let x = 0;
  let s = 3;
  while (x < w) {
    s = (s * 9301 + 49297) % 233280;
    const bw = 30 + (s % 50), bh = 60 + (s % 160);
    ctx.fillRect(x, 470 - bh, bw, bh + 10);
    x += bw + 4;
  }
  ctx.fillRect(0, 470, w, 250);
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.font = '62px "Archivo Black", Impact, sans-serif';
  ctx.fillText('BKLYN', w / 2, 560);
  ctx.font = '38px VT323, monospace';
  ctx.fillText('— ✈ —', w / 2, 605);
  ctx.font = '62px "Archivo Black", Impact, sans-serif';
  ctx.fillText('SAN DIEGO', w / 2, 670);
}
