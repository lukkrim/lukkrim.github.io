// shadows.js — soft contact shadows, so the furniture sits on the floor instead of floating
// over it. One blurry dark texture, stretched over flat planes just above the floor.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildShadows({ scene, canvasTex }) {
  const tex = canvasTex(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.2)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  const shadow = (x, z, w, d, dark, { y = 0.004, turn = 0 } = {}) => {
    const mat = new THREE.MeshBasicMaterial({ color: '#2a1220', map: tex, transparent: true, opacity: dark, depthWrite: false, fog: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.set(-Math.PI / 2, 0, turn);
    m.position.set(x, y, z);
    m.scale.set(w, d, 1);
    m.renderOrder = 1;
    scene.add(m);
  };

  // desk: a wide faint one under it, then a tighter one for each leg and the drawers
  const OVER_RUG = 0.028; // the desk's front edge stands over the rug, so these lie on top of it
  shadow(0, -0.95, 3.3, 1.7, 0.28, { y: OVER_RUG });
  shadow(0.9, -0.97, 0.95, 1.35, 0.5, { y: OVER_RUG + 0.001 });
  [[-1.24, -0.5], [-1.24, -1.4], [1.24, -0.5]].forEach(([x, z]) => shadow(x, z, 0.3, 0.3, 0.5, { y: OVER_RUG + 0.002 }));

  shadow(1.95, ROOM.wz + 0.4, 0.62, 0.6, 0.62); // plant pot

  // parallettes: one under each foot plate (placed like the feet in calisthenics.js)
  const turn = 0.35, size = 1.35;
  [-0.19, 0.19].forEach((px) => [-0.225, 0.225].forEach((pz) => {
    const x = (px * Math.cos(turn) + pz * Math.sin(turn)) * size;
    const z = (-px * Math.sin(turn) + pz * Math.cos(turn)) * size;
    shadow(-3.0 + x, -1.05 + z, 0.46, 0.24, 0.55, { turn });
  }));
}
