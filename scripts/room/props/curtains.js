// curtains.js — two sill-length curtains on a wooden rod, framing the window. They sway a
// little on their own; click one and it swishes. Oat linen: light and calm, so the sky through
// the window stays the main thing.
import * as THREE from 'three';
import { ROOM, INK } from '../kit.js';

const W = 0.36, TOP = 2.6, BOTTOM = 1.3, H = TOP - BOTTOM;
const PLEATS = 4.5, DEPTH = 0.022;

export function buildCurtains({ scene, rod, sphere, box, grad, canvasTex, clickable }, { onBubble }) {
  const z = ROOM.wz + 0.13;

  // wooden rod with round finials, on two small brackets
  rod([-1.92, TOP + 0.04, z], [0.22, TOP + 0.04, z], 0.016, '#a8703f');
  sphere(0.032, '#a8703f', [-1.94, TOP + 0.04, z], scene, 0.006);
  sphere(0.032, '#a8703f', [0.24, TOP + 0.04, z], scene, 0.006);
  [-1.8, 0.1].forEach((x) => box(0.025, 0.025, 0.12, '#8d5d33', [x, TOP + 0.04, z - 0.06], scene, 0.005));

  // linen texture: faint vertical weave, a few soft fold lines and a hem near the bottom
  const tex = canvasTex(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(80,40,40,0.05)';
    for (let x = 0; x < w; x += 3) ctx.fillRect(x, 0, 1, h);
    ctx.fillStyle = 'rgba(80,40,40,0.16)';
    ctx.fillRect(0, h - 22, w, 3); // hem stitch line
    ctx.fillStyle = 'rgba(80,40,40,0.08)';
    ctx.fillRect(0, h - 19, w, 19); // hem band
  });
  const mat = new THREE.MeshToonMaterial({ color: '#e4d6bd', map: tex, gradientMap: grad, side: THREE.DoubleSide });
  const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide });

  const panels = [-1.64, -0.08].map((cx, i) => {
    const geo = new THREE.PlaneGeometry(W, H, 24, 10);
    const pos = geo.attributes.position;
    const base = Float32Array.from(pos.array);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, BOTTOM + H / 2, z + 0.01);
    scene.add(mesh);
    // ink outline: the same shape, a bit bigger, just behind the fabric
    const outline = new THREE.Mesh(geo, inkMat);
    outline.scale.set((W + 0.018) / W, (H + 0.012) / H, 1);
    outline.position.z = -0.006;
    outline.raycast = () => {};
    mesh.add(outline);
    const panel = { mesh, geo, pos, base, phase: i * 1.7, swish: 0, t: 0 };
    shape(panel, 0);
    geo.computeVertexNormals();
    clickable(mesh, 'curtains', () => {
      panel.swish = 1;
      if (Math.random() < 0.35) onBubble?.('swish ~', mesh);
    });
    return panel;
  });

  // pleats along the width, plus a sway that grows toward the hem
  function shape(p, time) {
    const { pos, base } = p;
    const sway = 0.008 + p.swish * 0.05;
    for (let j = 0; j < pos.count; j++) {
      const x = base[j * 3], y = base[j * 3 + 1];
      const down = (H / 2 - y) / H; // 0 at the rod, 1 at the hem
      const u = (x + W / 2) / W;
      const pleat = Math.sin(u * PLEATS * Math.PI * 2) * DEPTH * (0.75 + 0.25 * down);
      const s = Math.sin(time + p.phase + u * 1.5) * sway * down * down;
      pos.array[j * 3] = x + s * 0.6;
      pos.array[j * 3 + 2] = pleat + s;
    }
    pos.needsUpdate = true;
  }

  return {
    update(dt) {
      panels.forEach((p) => {
        p.swish = Math.max(0, p.swish - dt * 0.7);
        p.t += dt * (0.8 + p.swish * 3); // a swish speeds the sway up, then it settles
        shape(p, p.t);
      });
    },
  };
}
