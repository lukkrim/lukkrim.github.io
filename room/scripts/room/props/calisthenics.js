// calisthenics.js — the calisthenics corner: a wall-mounted pull-up bar on the left wall
// and a pair of parallettes on the floor below it.
import * as THREE from 'three';
import { ROOM, pick } from '../kit.js';

export function buildPullUpBar({ scene, add, box, squareTube, clickable, pad }, { onBubble }) {
  // Two welded brackets (wall plate + arm + diagonal brace) bolted to the left wall,
  // with a round bar spanning the ends of the arms.
  const STEEL = '#b9c0d4';
  const LEFT_WALL = ROOM.leftWall;
  const pull = new THREE.Group();
  scene.add(pull);
  const BAR_Y = 2.34, ARM = 0.6;
  const barX = LEFT_WALL + ARM - 0.035;
  const bracketZ = [-1.2, -0.05];
  const boltMat = new THREE.MeshBasicMaterial({ color: '#2d2b4a' });
  bracketZ.forEach((z) => {
    box(0.016, 0.58, 0.1, STEEL, [LEFT_WALL + 0.008, BAR_Y - 0.2, z], pull, 0.006); // wall plate
    [BAR_Y + 0.05, BAR_Y - 0.45].forEach((y) => {
      const bolt = new THREE.Mesh(new THREE.CircleGeometry(0.011, 12), boltMat);
      bolt.position.set(LEFT_WALL + 0.0175, y, z);
      bolt.rotation.y = Math.PI / 2;
      pull.add(bolt);
    });
    box(ARM, 0.065, 0.065, STEEL, [LEFT_WALL + ARM / 2 + 0.016, BAR_Y, z], pull, 0.007); // arm
    squareTube([LEFT_WALL + 0.02, BAR_Y - 0.43, z], [LEFT_WALL + ARM * 0.62, BAR_Y - 0.02, z], 0.05, STEEL, pull); // brace
  });
  const pullBar = add(new THREE.CylinderGeometry(0.019, 0.019, bracketZ[1] - bracketZ[0] + 0.12, 20), '#dfe4f0', null, pull, 0.006);
  pullBar.rotation.x = Math.PI / 2;
  pullBar.position.set(barX, BAR_Y + 0.004, (bracketZ[0] + bracketZ[1]) / 2);

  let pullReps = 0;
  pull.traverse((o) => o.isMesh && clickable(o, 'do a pull-up', () => {
    pullReps = (pullReps % 12) + 1;
    onBubble?.(pullReps === 12 ? '12 reps! ✦ new PR' : `pull-up #${pullReps} 💪`, pullBar);
  }));

  pad(new THREE.BoxGeometry(0.3, 1.4, 0.26), [0, 0, 0], pullBar, pullBar);

  return { pullBar };
}

export function buildParallettes({ scene, add, box, clickable, pad }, { onBubble }) {
  // Wooden bars with grey sleeves on black uprights and flat foot plates.
  const parallettes = new THREE.Group();
  parallettes.position.set(-3.0, 0, -1.05);
  parallettes.rotation.y = 0.35;
  parallettes.scale.setScalar(1.35);
  scene.add(parallettes);
  // soft moonlight spill so the calisthenics corner doesn't vanish into the dark (dimmer by day)
  const cornerLight = new THREE.PointLight('#a9b8ff', 2.2, 3.2, 1.6);
  cornerLight.position.set(-2.7, 1.5, -0.4);
  scene.add(cornerLight);
  const PBLACK = '#23222e';
  const P_LEN = 0.52, P_H = 0.2;
  [-0.19, 0.19].forEach((x) => {
    const p = new THREE.Group();
    p.position.x = x;
    parallettes.add(p);
    const wood = add(new THREE.CylinderGeometry(0.02, 0.02, P_LEN - 0.12, 18), '#e8c48e', null, p, 0.005);
    wood.rotation.x = Math.PI / 2;
    wood.position.y = P_H;
    [-1, 1].forEach((s) => {
      const z = s * (P_LEN / 2 - 0.035);
      const sleeve = add(new THREE.CylinderGeometry(0.025, 0.025, 0.075, 18), '#b6bac6', null, p, 0.005);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, P_H, z);
      const cap = add(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 18), PBLACK, null, p, 0);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(0, P_H, z + s * 0.04);
      box(0.042, P_H - 0.03, 0.042, PBLACK, [0, (P_H - 0.03) / 2 + 0.008, z], p, 0.005); // upright
      box(0.24, 0.012, 0.075, PBLACK, [0, 0.006, z], p, 0.005); // foot plate
      const knob = add(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 14), PBLACK, null, p, 0.004);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(x > 0 ? 0.034 : -0.034, P_H - 0.07, z);
    });
  });
  parallettes.traverse((o) => o.isMesh && clickable(o, 'L-sit?', () => onBubble?.(pick(['L-sit: 10s… 11s… ✦', 'doing a handstand 🤸', 'planche...']), parallettes)));
  // one low box over the pair, bars and feet together
  pad(new THREE.BoxGeometry(0.72, 0.32, 0.68), [0, 0.15, 0], parallettes, parallettes.children[0].children[0]);
  return {
    setLook(l) { cornerLight.color.copy(l.corner); cornerLight.intensity = l.cornerI; },
  };
}
