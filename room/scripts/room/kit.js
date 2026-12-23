// kit.js — shared building blocks for the 3D room: room measurements, the cel-shaded
// toon material, ink outlines, and small helpers that add a shape to the scene in one call.
import * as THREE from 'three';

export const INK = '#0b0b14';
export const Y = new THREE.Vector3(0, 1, 0);

// Measurements the props line up against.
export const ROOM = {
  wz: -1.6, // back wall (window, shelf, cork board, poster hang here)
  deskY: 0.78, // desk top height
  leftWall: -3.54, // inner face of the left wall (pull-up bar is bolted here)
};

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createKit(scene) {
  // 3-step gradient = the flat cel-shaded look
  const grad = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.needsUpdate = true;
  const toonCache = {};
  const toon = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    return (toonCache[key] ||= new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra }));
  };
  const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

  // Inverted-hull outline: a slightly bigger back-faced copy, scaled per axis so the line
  // is `t` thick on every side no matter how the mesh is stretched.
  function ink(mesh, t = 0.01) {
    const g = mesh.geometry;
    g.computeBoundingBox();
    const size = new THREE.Vector3();
    const c = new THREE.Vector3();
    g.boundingBox.getSize(size);
    g.boundingBox.getCenter(c);
    const o = new THREE.Mesh(g, inkMat);
    const sx = size.x ? (size.x + (2 * t) / mesh.scale.x) / size.x : 1;
    const sy = size.y ? (size.y + (2 * t) / mesh.scale.y) / size.y : 1;
    const sz = size.z ? (size.z + (2 * t) / mesh.scale.z) / size.z : 1;
    o.scale.set(sx, sy, sz);
    o.position.set(c.x * (1 - sx), c.y * (1 - sy), c.z * (1 - sz));
    o.raycast = () => {};
    mesh.add(o);
    return mesh;
  }

  function add(geo, color, pos, parent = scene, outline = 0.01, matExtra) {
    const m = new THREE.Mesh(geo, typeof color === 'string' ? toon(color, matExtra) : color);
    if (pos) m.position.set(...pos);
    parent.add(m);
    if (outline) ink(m, outline);
    return m;
  }
  const box = (w, h, d, color, pos, parent, outline) => add(new THREE.BoxGeometry(w, h, d), color, pos, parent, outline);
  const cyl = (rt, rb, h, color, pos, parent, outline, seg = 24) =>
    add(new THREE.CylinderGeometry(rt, rb, h, seg), color, pos, parent, outline);
  const sphere = (r, color, pos, parent, outline, scale) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), typeof color === 'string' ? toon(color) : color);
    if (pos) m.position.set(...pos);
    if (scale) m.scale.set(...scale);
    parent = parent || scene;
    parent.add(m);
    if (outline) ink(m, outline);
    return m;
  };
  // round rod from point a to point b
  function rod(a, b, r, color, parent = scene) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const m = add(new THREE.CylinderGeometry(r, r, len, 12), color, null, parent, 0.008);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, B.clone().sub(A).normalize());
    return m;
  }
  // square steel tube from point a to point b
  function squareTube(a, b, s, color, parent) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const m = add(new THREE.BoxGeometry(s, A.distanceTo(B), s), color, null, parent, 0.007);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(Y, B.clone().sub(A).normalize());
    return m;
  }
  // texture drawn with a 2D canvas; tex.userData.redraw(fn) repaints it later
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.redraw = (fn) => { fn(ctx, w, h); t.needsUpdate = true; };
    return t;
  }

  // soft round glow, shared by the moon and the lamp bulb
  const glowTex = canvasTex(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,244,214,0.9)');
    g.addColorStop(0.25, 'rgba(255,236,190,0.35)');
    g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });

  // things the visitor can hover + click
  // (`name` lets the "Things in the room" buttons find the same action, see room.js)
  const clickables = [], named = {};
  const clickable = (obj, label, action, name) => {
    obj.userData.label = label;
    obj.userData.action = action;
    clickables.push(obj);
    if (name) named[name] = obj;
  };
  // An invisible, roomier shape around something thin or small. It only counts when the click
  // didn't land on anything else, so it never takes a click away from a neighbour.
  const pads = [];
  const pad = (geo, pos, parent, like) => {
    const m = new THREE.Mesh(geo);
    m.position.set(...pos);
    m.visible = false; // never drawn, but the raycaster still finds it
    m.userData = like.userData; // same label and action
    parent.add(m);
    pads.push(m);
    return m;
  };

  return { scene, grad, toon, ink, add, box, cyl, sphere, rod, squareTube, canvasTex, glowTex, clickables, clickable, named, pads, pad };
}
