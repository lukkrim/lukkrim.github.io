// shelf.js — wall shelf with books, a ping-pong paddle + ball and a tiny dumbbell.
// Click the paddle or ball to bounce the ball.
import * as THREE from 'three';
import { ROOM } from '../kit.js';

export function buildShelf({ scene, box, cyl, rod, sphere, clickable, pad }, { onBubble }) {
  const shelf = new THREE.Group();
  shelf.position.set(1.55, 2.05, ROOM.wz + 0.17);
  scene.add(shelf);
  box(1.3, 0.04, 0.24, '#b57b49', [0, 0, 0], shelf);
  [[-0.58, '#ff7a8a', 0.3], [-0.53, '#7fe0c3', 0.26], [-0.48, '#ffc94a', 0.32], [-0.43, '#a99cff', 0.24], [-0.38, '#efe3c6', 0.28]].forEach(([x, c, h]) =>
    box(0.045, h, 0.18, c, [x, 0.02 + h / 2, 0], shelf, 0.006)
  );
  const leaning = box(0.045, 0.26, 0.18, '#7d6fd6', [-0.3, 0.14, 0], shelf, 0.006);
  leaning.rotation.z = -0.35;

  // ping-pong paddle + ball
  const paddle = new THREE.Group();
  paddle.position.set(0.15, 0.17, 0);
  paddle.rotation.z = 0.25;
  shelf.add(paddle);
  const blade = cyl(0.085, 0.085, 0.012, '#e63946', [0, 0.06, 0], paddle);
  blade.rotation.x = Math.PI / 2;
  box(0.032, 0.1, 0.02, '#c98b5a', [0, -0.07, 0], paddle);
  const ball = sphere(0.022, '#ffffff', [0.38, 0.042, 0.02], shelf, 0.005);

  // tiny dumbbell for calisthenics days
  const db = new THREE.Group();
  db.position.set(0.5, 0.05, 0);
  shelf.add(db);
  rod([-0.07, 0, 0], [0.07, 0, 0], 0.01, '#5b5f7a', db);
  cyl(0.03, 0.03, 0.03, '#2d2b4a', [-0.06, 0, 0], db, 0.004).rotation.z = Math.PI / 2;
  cyl(0.03, 0.03, 0.03, '#2d2b4a', [0.06, 0, 0], db, 0.004).rotation.z = Math.PI / 2;

  let bounce = 0;
  const ping = () => { bounce = 1; onBubble?.('ping! … pong!', ball); };
  paddle.traverse((o) => o.isMesh && clickable(o, 'ping pong?', ping));
  clickable(ball, 'ping pong?', ping);
  pad(new THREE.BoxGeometry(0.28, 0.36, 0.16), [0, 0.02, 0], paddle, ball);
  pad(new THREE.SphereGeometry(0.07, 12, 8), [0.38, 0.06, 0.02], shelf, ball);

  return {
    paddle,
    update(dt) {
      if (bounce > 0) {
        bounce = Math.max(0, bounce - dt * 0.45);
        const k = 1 - bounce;
        ball.position.y = 0.042 + Math.abs(Math.sin(k * Math.PI * 6)) * 0.25 * bounce;
        ball.position.x = 0.38 + Math.sin(k * Math.PI * 3) * 0.12;
      }
    },
  };
}
