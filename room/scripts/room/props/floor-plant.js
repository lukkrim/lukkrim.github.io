// floor-plant.js — a tall monstera in a cream pot on the floor, right of the desk and under
// the clock. Its big split leaves sway a little; click it to water it and the leaves perk up.
import * as THREE from 'three';
import { ROOM, pick } from '../kit.js';

// a monstera leaf: a heart-shaped outline with a notch at the stem and a few slits on each side
function leafShape(w, h) {
  const s = new THREE.Shape();
  const slits = [0.3, 0.5, 0.7];
  const side = (dir) => {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      let x = Math.sin(Math.PI * Math.pow(t, 0.8)) * w * 0.5 * (1 - 0.15 * t);
      for (const c of slits) if (Math.abs(t - c) < 0.025) x *= 0.42; // a narrow cut toward the midrib
      pts.push([dir * x, t * h]);
    }
    return pts;
  };
  const right = side(1), left = side(-1).reverse();
  s.moveTo(0, h * 0.06); // the notch where the stem meets the leaf
  right.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.lineTo(x + 0.02, y)));
  left.forEach(([x, y]) => s.lineTo(x, y));
  s.lineTo(0, h * 0.06);
  return s;
}

export function buildFloorPlant({ scene, add, cyl, rod, clickable }, { onBubble }) {
  const plant = new THREE.Group();
  plant.position.set(1.95, 0, ROOM.wz + 0.4);
  scene.add(plant);

  // cream ceramic pot with a mustard rim and dark soil
  cyl(0.15, 0.12, 0.34, '#efe6d4', [0, 0.17, 0], plant, 0.008, 32);
  cyl(0.158, 0.158, 0.045, '#e3b04a', [0, 0.33, 0], plant, 0.006, 32);
  cyl(0.142, 0.142, 0.012, '#4a3426', [0, 0.35, 0], plant, 0, 32);

  // stems fan out from the soil; a leaf at the end of each
  const leaves = [];
  const greens = ['#4f9a5e', '#5fae68', '#468a54'];
  const spec = [
    // [angle around the pot, how far out, height, leaf size, tilt]; low leaves reach out flatter
    [0.3, 0.3, 1.22, 0.34, 0.5], [1.1, 0.36, 0.95, 0.32, 0.75], [1.9, 0.32, 1.12, 0.33, 0.6],
    [2.6, 0.38, 0.78, 0.3, 0.95], [3.3, 0.34, 1.02, 0.32, 0.7], [4.0, 0.4, 0.7, 0.3, 1.0],
    [4.7, 0.33, 1.15, 0.34, 0.55], [5.5, 0.38, 0.85, 0.31, 0.85], [0.9, 0.15, 1.32, 0.3, 0.35],
    [2.3, 0.12, 1.28, 0.28, 0.4],
  ];
  spec.forEach(([a, out, y, size, tilt], i) => {
    const back = Math.cos(a) < 0 ? 0.3 : 0.8; // leaves reaching toward the wall stay close to it
    const end = [Math.sin(a) * out, y, Math.cos(a) * out * back];
    rod([0, 0.35, 0], end, 0.007, '#5c8a4a', plant);
    const g = new THREE.Group();
    g.position.set(...end);
    g.rotation.order = 'YXZ';
    // face each leaf partway toward the room, so it shows its shape instead of its edge
    g.rotation.y = Math.atan2(Math.sin(a), Math.cos(a)) * 0.45;
    g.rotation.x = -tilt;
    plant.add(g);
    const geo = new THREE.ExtrudeGeometry(leafShape(size * 0.85, size), { depth: 0.006, bevelEnabled: false, curveSegments: 4 });
    geo.translate(0, 0, -0.003);
    add(geo, greens[i % greens.length], [0, 0, 0], g, 0.006);
    g.userData.base = { x: g.rotation.x, z: 0 };
    g.userData.phase = i * 1.3;
    leaves.push(g);
  });

  let perk = 0;
  const water = () => {
    perk = 1;
    onBubble?.(pick(['💧 glug glug', 'thanks for the water ✿', 'growing a new leaf… slowly']), leaves[8]);
  };
  plant.traverse((o) => o.isMesh && clickable(o, 'water the plant', water));

  return {
    update(dt, time) {
      perk = Math.max(0, perk - dt * 0.8);
      leaves.forEach((g) => {
        const lift = Math.sin(perk * Math.PI) * 0.25; // leaves lift up a little, then settle
        g.rotation.x = g.userData.base.x + lift;
        g.rotation.z = Math.sin(time * 0.7 + g.userData.phase) * 0.04;
      });
    },
  };
}
