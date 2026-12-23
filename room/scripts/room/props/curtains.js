// curtains.js — two sill-length curtains on a wooden rod, framing the window. Click one to
// close them: both panels slide across the window and the room dims to lamp light (room.js
// reads closed() for that). Click again to open them. Oat linen: light and calm, so the sky
// through the window stays the main thing while they're open.
// The rod stands out from the wall, past the sill, so closed curtains hang in front of the
// cat instead of through it; it naps behind them.
import * as THREE from 'three';
import { ROOM, INK, pick } from '../kit.js';

const W = 0.36, TOP = 2.6, BOTTOM = 1.3, H = TOP - BOTTOM;
const PLEATS = 4.5, DEPTH = 0.022;
const OPEN_W = 0.36, CLOSED_W = 1.0; // each panel's width open and closed
const OUTER = [-1.82, 0.1]; // where each panel's outer edge stays fixed on the rod

export function buildCurtains({ scene, rod, sphere, box, grad, canvasTex, clickable }, { onBubble }) {
  const z = ROOM.wz + 0.33;

  // wooden rod with round finials, on two brackets that reach out past the sill
  rod([-1.92, TOP + 0.04, z], [0.22, TOP + 0.04, z], 0.016, '#a8703f');
  sphere(0.032, '#a8703f', [-1.94, TOP + 0.04, z], scene, 0.006);
  sphere(0.032, '#a8703f', [0.24, TOP + 0.04, z], scene, 0.006);
  [-1.8, 0.1].forEach((x) => box(0.025, 0.025, 0.3, '#8d5d33', [x, TOP + 0.04, z - 0.15], scene, 0.005));

  // linen texture: faint vertical weave and a stitched hem near the bottom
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

  let target = 0, amount = 0; // 0 = open, 1 = closed
  const label = () => (target ? 'open the curtains' : 'close the curtains');

  const panels = OUTER.map((edge, i) => {
    const geo = new THREE.PlaneGeometry(W, H, 32, 10);
    const pos = geo.attributes.position;
    const base = Float32Array.from(pos.array);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, BOTTOM + H / 2, z + 0.01 + i * 0.015); // the right panel overlaps in front
    scene.add(mesh);
    // ink outline: a flat copy (same sway, no pleats), a bit bigger and set behind the
    // deepest pleat, so it only ever shows as a line around the edge
    const outlineGeo = new THREE.PlaneGeometry(W, H, 32, 10);
    const outline = new THREE.Mesh(outlineGeo, inkMat);
    outline.position.z = -DEPTH - 0.008;
    outline.raycast = () => {};
    mesh.add(outline);
    const panel = { mesh, pos, base, outline, opos: outlineGeo.attributes.position, edge, side: i ? -1 : 1, phase: i * 1.7, t: 0 };
    place(panel);
    shape(panel, 0);
    geo.computeVertexNormals();
    return panel;
  });

  const toggle = () => {
    target = target ? 0 : 1;
    panels.forEach((p) => { p.mesh.userData.label = label(); });
    onBubble?.(target
      ? pick(['cozy mode ☾', 'nap time…', "the cat's still back there, zzz"])
      : pick(['let the light in', 'hello, outside ✦']), panels[0].mesh);
  };
  panels.forEach((p) => clickable(p.mesh, label(), toggle, 'curtains'));

  // each panel keeps its outer edge on the rod and stretches toward the middle
  function place(p) {
    const w = OPEN_W + (CLOSED_W - OPEN_W) * amount;
    p.mesh.scale.set(w / W, 1, 1 - 0.25 * amount); // pleats flatten a little as the fabric spreads
    p.mesh.position.x = p.edge + (p.side * w) / 2;
    p.outline.scale.set((w + 0.018) / w, (H + 0.012) / H, 1); // a constant-width ink border
  }

  // pleats along the width, plus a sway that grows toward the hem (bigger while moving)
  function shape(p, time, moving = 0) {
    const { pos, base, opos } = p;
    const sway = 0.008 + moving * 0.03;
    for (let j = 0; j < pos.count; j++) {
      const x = base[j * 3], y = base[j * 3 + 1];
      const down = (H / 2 - y) / H; // 0 at the rod, 1 at the hem
      const u = (x + W / 2) / W;
      const pleat = Math.sin(u * PLEATS * Math.PI * 2) * DEPTH * (0.75 + 0.25 * down);
      const s = Math.sin(time + p.phase + u * 1.5) * sway * down * down;
      pos.array[j * 3] = opos.array[j * 3] = x + s * 0.3;
      pos.array[j * 3 + 2] = pleat + s;
      opos.array[j * 3 + 2] = s;
    }
    pos.needsUpdate = opos.needsUpdate = true;
  }

  return {
    closed: () => amount,
    update(dt) {
      const before = amount;
      amount += (target - amount) * Math.min(1, dt * 2.6);
      if (Math.abs(target - amount) < 0.002) amount = target;
      const moving = Math.min(1, Math.abs(amount - before) / Math.max(dt, 1e-3));
      panels.forEach((p) => {
        p.t += dt * (0.8 + moving * 2);
        place(p);
        shape(p, p.t, moving);
      });
    },
  };
}
