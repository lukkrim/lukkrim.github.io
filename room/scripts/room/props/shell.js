// shell.js — lights, floor, ceiling, walls, and the window frame.
// setLook() moves the lights and the paint between night and day (see sky-looks.js).
// Day colors are the room's real paint (sage walls, oak floor, warm white ceiling); night
// colors are how that paint reads under moonlight.
// Clicking the window glass skips ahead in time.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildShell({ scene, box, grad, canvasTex, clickable }, { onWindow } = {}) {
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
  const paint = (night, day, map = null) => {
    const m = new THREE.MeshToonMaterial({ color: night, gradientMap: grad, map });
    m.userData.night = new THREE.Color(night);
    m.userData.day = new THREE.Color(day);
    return m;
  };
  // oak planks: near-white texture (the material color tints it), seams and staggered board ends
  const planks = canvasTex(256, 256, (ctx, w, h) => {
    const n = 4, pw = w / n;
    for (let i = 0; i < n; i++) {
      const tone = 236 + ((i * 37) % 19);
      ctx.fillStyle = `rgb(${tone},${tone - 4},${tone - 10})`;
      ctx.fillRect(i * pw, 0, pw, h);
      // a little grain
      ctx.fillStyle = 'rgba(120,90,60,0.07)';
      for (let g = 0; g < 5; g++) ctx.fillRect(i * pw + 6 + g * 11, 0, 2, h);
      // board end, at a different height on each plank
      ctx.fillStyle = 'rgba(70,50,35,0.55)';
      ctx.fillRect(i * pw, ((i * 97) % h), pw, 2);
    }
    ctx.fillStyle = 'rgba(70,50,35,0.6)';
    for (let i = 0; i <= n; i++) ctx.fillRect(i * pw - 1, 0, 2, h);
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(10, 3);
  const WALL = paint('#353a66', '#a7bba3');
  const SIDE = paint('#2f335d', '#9db19a');
  const FLOOR = paint('#3a2d3e', '#9c7656', planks);
  const CEIL = paint('#22223f', '#f1e9da');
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
  box(7.2, 0.12, 0.04, '#f1e9da', [0, 0.06, wz + 0.08], scene, 0.006);

  // ---------- window frame + sill ----------
  const FRAME = '#f1e9da';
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
  if (onWindow) {
    clickable(glass, 'skip ahead in time', () => onWindow(glass), 'time');
    glass.userData.behind = true; // things on the sill win over it when a click lands close to them
  }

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
