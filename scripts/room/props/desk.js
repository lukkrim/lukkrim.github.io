// desk.js — the desk with its drawer unit, the rug, a stack of books and a potted plant.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildDesk({ scene, add, box, cyl, sphere }) {
  const { deskY } = ROOM;

  // ---------- desk ----------
  const WOOD = '#c98b5a';
  box(2.6, 0.06, 1.0, WOOD, [0, deskY - 0.03, -0.95]);
  [[-1.24, -0.5], [-1.24, -1.4], [1.24, -0.5], [1.24, -1.4]].forEach(([x, z]) => box(0.06, deskY - 0.06, 0.06, '#a8703f', [x, (deskY - 0.06) / 2, z]));
  box(0.55, 0.62, 0.9, '#b57b49', [0.9, 0.38, -0.97]);
  box(0.47, 0.22, 0.02, '#c98b5a', [0.9, 0.55, -0.51], scene, 0.006);
  box(0.47, 0.26, 0.02, '#c98b5a', [0.9, 0.25, -0.51], scene, 0.006);
  sphere(0.018, '#efe3c6', [0.9, 0.55, -0.49], scene, 0.004);
  sphere(0.018, '#efe3c6', [0.9, 0.25, -0.49], scene, 0.004);

  // ---------- rug: dusty coral, braided with cream rings ----------
  const rings = [[1.3, '#e0897c'], [1.16, '#f1e2cc'], [1.06, '#e0897c'], [0.62, '#f1e2cc'], [0.52, '#d9776b']];
  rings.forEach(([r, c], i) => {
    const ring = add(new THREE.CylinderGeometry(r, r, 0.015 + i * 0.002, 48), c, [0.2, 0.01 + i * 0.001, 0.2], scene, i === 0 ? 0.01 : 0);
    ring.scale.set(1.4, 1, 0.8);
  });

  return { deskY };
}

export function buildBooks({ scene, box }) {
  const books = new THREE.Group();
  books.position.set(-1.05, ROOM.deskY, -0.72);
  scene.add(books);
  [['#a99cff', 0.3, 0.05], ['#ffc94a', 0.27, -0.12], ['#ff7a8a', 0.29, 0.1]].forEach(([c, w, r], i) => {
    const b = box(w, 0.05, 0.2, c, [0, 0.026 + i * 0.052, 0], books, 0.006);
    b.rotation.y = r;
  });
}

export function buildPlant({ scene, cyl, sphere }) {
  const plant = new THREE.Group();
  plant.position.set(1.08, ROOM.deskY, -1.25);
  scene.add(plant);
  cyl(0.085, 0.065, 0.14, '#e07a5f', [0, 0.07, 0], plant);
  cyl(0.09, 0.09, 0.02, '#e07a5f', [0, 0.14, 0], plant, 0.006);
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Group();
    leaf.position.set(0, 0.15, 0);
    leaf.rotation.set(Math.sin(a) * 0.65, 0, Math.cos(a) * 0.65);
    sphere(0.05, i % 2 ? '#6fbf73' : '#58a660', [0, 0.11, 0], leaf, 0.006, [0.55, 2.3, 0.3]);
    plant.add(leaf);
    leaves.push(leaf);
  }
  return {
    update(dt, time) { leaves.forEach((l, i) => (l.rotation.y = Math.sin(time * 0.6 + i) * 0.05)); },
  };
}
