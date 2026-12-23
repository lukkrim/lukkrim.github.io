// window-light.js — the patch of light the window throws on the floor and rug: four soft
// panes, leaning away from the sun (or the moon). Long and warm at golden hour, short at
// midday, faint blue at night. room.js works out how strong it is from the sky, the curtains
// and the clouds.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

const LEFT = -1.475, RIGHT = -0.225, SILL = 1.27, HEAD = 2.37; // the glass
const SIDEWAYS = 0.42; // how far it leans to the right for each meter into the room

export function buildWindowLight({ scene, canvasTex }) {
  const tex = canvasTex(256, 256, (ctx, w, h) => {
    // each pane is drawn blurred, so the edges are soft and the bars between them stay readable
    const edge = 26, bar = 13;
    const pw = (w - edge * 2 - bar) / 2, ph = (h - edge * 2 - bar) / 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = '#fff';
    ctx.shadowBlur = 15;
    ctx.shadowOffsetX = 1000; // draw the panes off to the side and keep only their blurred shadow
    ctx.fillStyle = '#fff';
    for (const x of [edge, edge + pw + bar]) for (const y of [edge, edge + ph + bar]) ctx.fillRect(x - 1000, y, pw, ph);
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const patch = new THREE.Mesh(geo, mat);
  patch.position.y = 0.032; // just above the rug
  patch.renderOrder = 2; // after the contact shadows
  patch.frustumCulled = false; // its corners move
  scene.add(patch);

  // how far the light reaches into the room for each meter of height
  const reach = (elev) => {
    const stops = [[-12, 0.95], [-4, 1.05], [3, 1.16], [12, 1.0], [35, 0.74]];
    if (elev <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [a, ra] = stops[i - 1], [b, rb] = stops[i];
      if (elev <= b) return ra + ((rb - ra) * (elev - a)) / (b - a);
    }
    return stops.at(-1)[1];
  };

  return {
    setLook(l) {
      mat.color.copy(l.key);
      mat.opacity = l.patch;
      patch.visible = l.patch > 0.01;
      if (!patch.visible) return;
      const near = SILL * reach(l.elev), far = HEAD * reach(l.elev);
      // the plane's corners run: head left, head right, sill left, sill right
      [[LEFT, far], [RIGHT, far], [LEFT, near], [RIGHT, near]].forEach(([x, d], i) =>
        geo.attributes.position.setXYZ(i, x + d * SIDEWAYS, 0, ROOM.wz + d));
      geo.attributes.position.needsUpdate = true;
    },
  };
}
