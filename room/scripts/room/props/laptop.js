// laptop.js — the open laptop. Its screen shows a tiny copy of the name tag; the camera
// flies into this screen at the end of the scroll.
import * as THREE from 'three';
import { INK, ROOM } from '../kit.js';
import { goTo } from '../../lib/dom.js';

export function buildLaptop({ scene, box, canvasTex, clickable }) {
  const laptop = new THREE.Group();
  laptop.position.set(0.05, ROOM.deskY, -0.82);
  laptop.rotation.y = -0.04;
  scene.add(laptop);
  box(0.64, 0.025, 0.44, '#cfd3e3', [0, 0.0125, 0], laptop);
  box(0.56, 0.004, 0.2, '#5b5f7a', [0, 0.027, -0.06], laptop, 0);
  box(0.16, 0.003, 0.1, '#b6bbcf', [0, 0.026, 0.13], laptop, 0);
  const lid = new THREE.Group();
  lid.position.set(0, 0.025, -0.22);
  lid.rotation.x = -0.26;
  laptop.add(lid);
  box(0.64, 0.42, 0.018, '#cfd3e3', [0, 0.21, 0], lid);
  // sticker on the back of the lid
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshBasicMaterial({ color: '#ffc94a' }));
  sticker.position.set(0.12, 0.27, -0.0101);
  sticker.rotation.y = Math.PI;
  lid.add(sticker);

  const screenTex = canvasTex(1024, 640, () => {});
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.3625), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(0, 0.215, 0.0095);
  lid.add(screen);
  const screenLight = new THREE.PointLight('#9fb4ff', 0.9, 2.2, 2);
  screenLight.position.set(0, 0.2, 0.25);
  lid.add(screenLight);
  laptop.traverse((o) => o.isMesh && clickable(o, 'open it ↓', () => goTo('content')));

  let screenTick = 0;
  return {
    screen,
    setLook(l) { screenLight.intensity = l.screenI; },
    redraw() { screenTex.userData.redraw((c, w, h) => drawScreen(c, w, h, 0)); },
    update(dt, time) {
      // twinkle + blinking cursor, twice a second is plenty
      screenTick += dt;
      if (screenTick > 0.5) {
        screenTick = 0;
        screenTex.userData.redraw((c, w, h) => drawScreen(c, w, h, time));
      }
    },
  };
}

function drawScreen(ctx, w, h, t = 0) {
  ctx.fillStyle = '#121433';
  ctx.fillRect(0, 0, w, h);
  // stars
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + i));
    ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
    const s = rnd() < 0.15 ? 3 : 2;
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
  // menu bar
  ctx.fillStyle = '#1e2050';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = '#ffc94a';
  ctx.font = '30px VT323, monospace';
  ctx.fillText('☾ samson\'s room', 18, 29);
  ctx.fillStyle = '#cfd3ff';
  const now = new Date();
  ctx.textAlign = 'right';
  ctx.fillText(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), w - 18, 29);
  ctx.textAlign = 'left';
  // name tag
  const tw = 600, th = 400, tx = (w - tw) / 2, ty = 120;
  ctx.fillStyle = INK;
  roundRect(ctx, tx + 14, ty + 14, tw, th, 28);
  ctx.fill();
  ctx.fillStyle = '#ffc94a';
  roundRect(ctx, tx, ty, tw, th, 28);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = '74px "Archivo Black", Impact, sans-serif';
  ctx.fillText('HELLO', w / 2, ty + 92);
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.fillText('my name is', w / 2, ty + 132);
  ctx.fillStyle = '#fffaf0';
  roundRect(ctx, tx + 34, ty + 158, tw - 68, th - 192, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '96px "Archivo Black", Impact, sans-serif';
  ctx.fillText('SAMSON', w / 2, ty + 300);
  ctx.textAlign = 'left';
  if (Math.floor(t * 2) % 2 === 0) {
    ctx.fillStyle = '#ffc94a';
    ctx.fillRect(w - 46, h - 44, 18, 28);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
