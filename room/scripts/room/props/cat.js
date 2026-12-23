// cat.js — the orange cat asleep on the windowsill (breathing, tail sway, floating z's).
// Click to pet it.
import * as THREE from 'three';
import { INK, ROOM, pick } from '../kit.js';

export function buildCat({ scene, add, sphere, canvasTex, clickable, pad }, { onBubble, sillTop }) {
  const cat = new THREE.Group();
  cat.position.set(-1.25, sillTop, ROOM.wz + 0.17);
  cat.rotation.y = Math.PI - 0.7;
  scene.add(cat);
  const CAT = '#f0a35e';
  const catBody = sphere(0.1, CAT, [0, 0.07, 0], cat, 0.008, [1.6, 0.72, 1.05]);
  const catHead = new THREE.Group();
  catHead.position.set(-0.15, 0.1, 0.04);
  cat.add(catHead);
  sphere(0.078, CAT, [0, 0, 0], catHead, 0.008);
  sphere(0.032, '#fff4e6', [-0.058, -0.022, 0], catHead, 0, [0.6, 0.7, 1.25]); // muzzle
  [[-0.036, 1], [0.036, -1]].forEach(([z, s]) => {
    const ear = add(new THREE.ConeGeometry(0.03, 0.065, 4), CAT, [0.005, 0.075, z * 1.25], catHead, 0.005);
    ear.rotation.x = s * 0.4;
  });
  // front paws
  sphere(0.026, '#fff4e6', [-0.17, 0.02, 0.07], cat, 0.004, [1.4, 0.7, 1]);
  sphere(0.026, '#fff4e6', [-0.15, 0.02, -0.03], cat, 0.004, [1.4, 0.7, 1]);
  // closed eyes
  [[-0.025], [0.025]].forEach(([z]) => {
    const e = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0025, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: INK }));
    e.position.set(-0.072, 0.012, z * 1.1);
    e.rotation.set(0, -Math.PI / 2, Math.PI);
    catHead.add(e);
  });
  sphere(0.009, '#ff8fa3', [-0.078, -0.008, 0], catHead, 0); // nose
  const tail = add(new THREE.TorusGeometry(0.15, 0.02, 8, 24, Math.PI * 0.9), CAT, [0.02, 0.025, 0], cat, 0.006);
  tail.rotation.set(Math.PI / 2, 0, -0.3);
  const zzz = [];
  for (let i = 0; i < 3; i++) {
    const zt = canvasTex(64, 64, (ctx) => {
      ctx.font = 'bold 44px "Archivo Black", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.strokeText('z', 18, 46);
      ctx.fillText('z', 18, 46);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zt, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.phase = i / 3;
    cat.add(s);
    zzz.push(s);
  }
  let purr = 0;
  let hop = 0; // counts down through one small hop
  cat.traverse((o) => o.isMesh && clickable(o, 'pet the cat', () => { purr = 1; onBubble?.(pick(['purrrr~', 'mrrp?', '*slow blink*', 'zzz… purr']), catHead); }, 'cat'));
  pad(new THREE.BoxGeometry(0.46, 0.28, 0.32), [-0.03, 0.12, 0], cat, catBody);

  return {
    // a small stir in its sleep, to show that things here react
    nudge() { hop = 1; },
    update(dt, time) {
      hop = Math.max(0, hop - dt * 1.1);
      cat.position.y = sillTop + Math.sin(hop * Math.PI) ** 2 * 0.035;
      cat.rotation.z = Math.sin(hop * Math.PI * 4) * 0.06 * hop;
      purr = Math.max(0, purr - dt * 0.5);
      const breath = 1 + Math.sin(time * 1.6) * 0.035 + Math.sin(time * 30) * 0.01 * purr;
      catBody.scale.set(1.7, 0.75 * breath, 1.05 * breath);
      catHead.rotation.z = Math.sin(time * 0.8) * 0.04 + purr * 0.15;
      tail.rotation.z = -0.3 + Math.sin(time * 1.1) * 0.06 + Math.sin(time * 8) * 0.12 * purr;
      zzz.forEach((z) => {
        const k = (time * 0.22 + z.userData.phase) % 1;
        z.position.set(-0.2 - k * 0.08, 0.18 + k * 0.3, 0.06 + Math.sin(k * 6) * 0.03);
        const sc = 0.04 + k * 0.05;
        z.scale.set(sc, sc, 1);
        z.material.opacity = Math.sin(k * Math.PI) * 0.95;
      });
    },
  };
}
