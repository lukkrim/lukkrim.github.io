// shell.js — lights, floor, ceiling, walls, and the window frame.
// setLook() moves the lights and the wall paint between night and day (see sky-looks.js).
// Clicking the window glass skips ahead in time.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildShell({ scene, box, grad, clickable }, { onWindow } = {}) {
  // ---------- lights ----------
  const ambient = new THREE.AmbientLight('#6a6fb8', 1.1);
  scene.add(ambient);
  const keyLight = new THREE.DirectionalLight('#a9b8ff', 1.6); // moonlight at night, sunlight by day
  keyLight.position.set(-2.5, 4, -5);
  scene.add(keyLight);
  const fill = new THREE.DirectionalLight('#ffb3c7', 0.35);
  fill.position.set(4, 3, 4);
  scene.add(fill);

  // ---------- room shell ----------
  // The shell has its own materials (not the shared toon cache) so its paint can change
  // with the time of day: [night color, day color].
  const paint = (night, day) => {
    const m = new THREE.MeshToonMaterial({ color: night, gradientMap: grad });
    m.userData.night = new THREE.Color(night);
    m.userData.day = new THREE.Color(day);
    return m;
  };
  const WALL = paint('#3a3468', '#7d70c4');
  const SIDE = paint('#332e5e', '#7266b8');
  const FLOOR = paint('#27234a', '#4f4590');
  const CEIL = paint('#211e42', '#463f86');
  const painted = [WALL, SIDE, FLOOR, CEIL];
  const { wz } = ROOM;
  box(8, 0.1, 8, FLOOR, [0, -0.05, 0.4], scene, 0);
  box(8, 0.1, 8, CEIL, [0, 4.25, 0.4], scene, 0); // ceiling (keeps the rain outside)
  // back wall with a window hole: x [-1.55, -0.15], y [1.25, 2.45]
  box(2.45, 4.2, 0.12, WALL, [-2.775, 2.1, wz], scene, 0);
  box(4.15, 4.2, 0.12, WALL, [1.925, 2.1, wz], scene, 0);
  box(1.4, 1.25, 0.12, WALL, [-0.85, 0.625, wz], scene, 0);
  box(1.4, 1.75, 0.12, WALL, [-0.85, 3.325, wz], scene, 0);
  box(0.12, 4.2, 8, SIDE, [-3.6, 2.1, 2.4], scene, 0);
  box(0.12, 4.2, 8, SIDE, [3.6, 2.1, 2.4], scene, 0);
  // baseboard
  box(7.2, 0.12, 0.04, '#e9dcc0', [0, 0.06, wz + 0.08], scene, 0.006);

  // ---------- window frame + sill ----------
  const FRAME = '#efe3c6';
  // The frame sits *inside* the wall opening (x -1.55..-0.15, y 1.25..2.45) and every
  // face is offset from the wall's faces, so no two surfaces share a plane (no z-fighting).
  const SILL_TOP = 1.268;
  const HEAD_BOT = 2.37;
  const sideH = 2.465 - SILL_TOP;
  box(1.43, 2.465 - HEAD_BOT, 0.156, FRAME, [-0.85, (HEAD_BOT + 2.465) / 2, wz + 0.019]); // head (slightly proud of the jambs)
  box(0.085, sideH, 0.15, FRAME, [-1.5175, SILL_TOP + sideH / 2, wz + 0.017]); // left jamb
  box(0.085, sideH, 0.15, FRAME, [-0.1825, SILL_TOP + sideH / 2, wz + 0.017]); // right jamb
  const innerH = HEAD_BOT - SILL_TOP;
  box(0.035, innerH, 0.04, FRAME, [-0.85, SILL_TOP + innerH / 2, wz + 0.012], scene, 0.006); // mullion
  box(1.27, 0.035, 0.034, FRAME, [-0.85, SILL_TOP + innerH / 2, wz + 0.01], scene, 0.006); // transom
  box(1.7, 0.06, 0.34, FRAME, [-0.85, SILL_TOP - 0.03, wz + 0.12]); // sill
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.34, innerH),
    new THREE.MeshBasicMaterial({ color: '#a9c1ff', transparent: true, opacity: 0.07, depthWrite: false })
  );
  glass.position.set(-0.85, SILL_TOP + innerH / 2, wz - 0.022);
  scene.add(glass);
  if (onWindow) clickable(glass, 'look outside', () => onWindow(glass));

  return {
    sillTop: SILL_TOP,
    setLook(l) {
      ambient.color.copy(l.amb); ambient.intensity = l.ambI;
      keyLight.color.copy(l.key); keyLight.intensity = l.keyI;
      fill.color.copy(l.fill); fill.intensity = l.fillI;
      painted.forEach((m) => m.color.lerpColors(m.userData.night, m.userData.day, l.wall));
    },
  };
}
