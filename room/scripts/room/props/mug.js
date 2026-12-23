// mug.js — mint mug of tea with rising steam. Click it for a puff of extra steam.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildMug({ scene, add, cyl, toon, canvasTex, clickable, pad }, { onBubble }) {
  const mug = new THREE.Group();
  mug.position.set(0.55, ROOM.deskY, -0.62);
  scene.add(mug);
  cyl(0.052, 0.048, 0.11, '#7fe0c3', [0, 0.055, 0], mug);
  add(new THREE.TorusGeometry(0.03, 0.009, 8, 20), '#7fe0c3', [0.058, 0.058, 0], mug, 0.004); // handle
  const tea = new THREE.Mesh(new THREE.CircleGeometry(0.046, 24), toon('#8a5a3c'));
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = 0.1;
  mug.add(tea);

  const puffTex = canvasTex(64, 64, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  const puffs = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.phase = i / 6;
    mug.add(s);
    puffs.push(s);
  }
  let steamBoost = 0;
  mug.traverse((o) => o.isMesh && clickable(o, 'sip tea', () => { steamBoost = 1; onBubble?.('still warm ☕', mug); }));
  pad(new THREE.SphereGeometry(0.12, 12, 8), [0.02, 0.07, 0], mug, tea);

  return {
    update(dt, time) {
      steamBoost = Math.max(0, steamBoost - dt * 0.4);
      puffs.forEach((s) => {
        const k = (time * (0.25 + steamBoost * 0.4) + s.userData.phase) % 1;
        s.position.set(Math.sin(k * 6 + s.userData.phase * 10) * 0.02, 0.12 + k * 0.28, 0);
        const sc = 0.04 + k * 0.1;
        s.scale.set(sc, sc, 1);
        s.material.opacity = Math.sin(k * Math.PI) * (0.35 + steamBoost * 0.4);
      });
    },
  };
}
