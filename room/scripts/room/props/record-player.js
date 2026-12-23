// record-player.js — a small turntable on the right end of the desk. Click it to play or
// pause the lofi music (the same radio as the player in the corner). While the music plays
// the record spins, the tonearm rests on it and little notes float up.
import * as THREE from 'three';
import { ROOM, INK } from '../kit.js';

const RPM = 33.3;

export function buildRecordPlayer({ scene, box, cyl, sphere, grad, canvasTex, clickable }, { onToggle, onBubble }) {
  const tt = new THREE.Group();
  tt.position.set(0.98, ROOM.deskY, -0.8);
  tt.rotation.y = -0.18;
  scene.add(tt);

  // walnut plinth with two little knobs at the front
  box(0.36, 0.06, 0.3, '#6b4430', [0, 0.03, 0], tt, 0.006);
  [-0.13, -0.09].forEach((x) => sphere(0.011, '#e9dcc0', [x, 0.045, 0.14], tt, 0.003));

  // platter, record and its label (they spin together)
  const disc = new THREE.Group();
  disc.position.set(-0.03, 0.06, 0);
  tt.add(disc);
  cyl(0.122, 0.122, 0.01, '#3a3848', [0, 0.005, 0], disc, 0.004, 40);
  cyl(0.112, 0.112, 0.006, '#17161f', [0, 0.013, 0], disc, 0, 40); // the record
  // a couple of lighter grooves so you can see it turning
  const grooves = canvasTex(256, 256, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = '#17161f';
    ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    [60, 82, 104, 120].forEach((r) => { ctx.beginPath(); ctx.arc(c, c, r, 0.3, 2.4); ctx.stroke(); });
    ctx.fillStyle = '#e0897c'; // coral label, like the rug
    ctx.beginPath(); ctx.arc(c, c, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f1e2cc';
    ctx.fillRect(c - 26, c - 6, 52, 4);
    ctx.fillRect(c - 18, c + 6, 36, 3);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(c, c, 4, 0, Math.PI * 2); ctx.fill();
  });
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.112, 40), new THREE.MeshToonMaterial({ map: grooves, gradientMap: grad }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.0165;
  disc.add(top);
  cyl(0.004, 0.004, 0.02, '#d9d6e6', [0, 0.02, 0], disc, 0); // spindle

  // tonearm: swings from its rest (beside the record) onto the record while playing
  const arm = new THREE.Group();
  arm.position.set(0.135, 0.075, -0.1);
  tt.add(arm);
  cyl(0.018, 0.022, 0.03, '#d9d6e6', [0, -0.006, 0], arm, 0.004); // pivot base
  box(0.008, 0.008, 0.2, '#d9d6e6', [0, 0.012, 0.1], arm, 0.003); // arm
  box(0.022, 0.012, 0.03, '#2d2b3a', [0, 0.008, 0.2], arm, 0.003); // headshell
  const REST = 0.05, PLAY = -0.6;

  // floating notes while the music plays
  const noteTex = canvasTex(64, 64, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.font = '48px "Archivo Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.strokeText('♪', w / 2, w / 2 + 2);
    ctx.fillStyle = '#ffc94a';
    ctx.fillText('♪', w / 2, w / 2 + 2);
  });
  const notes = [0, 1, 2].map((i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, opacity: 0, depthWrite: false }));
    s.scale.setScalar(0.07);
    s.userData.phase = i / 3;
    tt.add(s);
    return s;
  });

  let playing = false, armAngle = REST, noteLevel = 0, age = 0;
  arm.rotation.y = REST;
  const label = () => (playing ? 'pause the music' : 'play some music');
  const parts = [];
  tt.traverse((o) => o.isMesh && parts.push(o));
  const relabel = () => parts.forEach((o) => { o.userData.label = label(); });
  parts.forEach((o) => clickable(o, label(), () => {
    onBubble?.(playing ? 'paused ☾' : 'now playing ♪', tt);
    onToggle?.();
  }, 'music'));

  return {
    setPlaying(on) { playing = on; relabel(); },
    update(dt) {
      armAngle += ((playing ? PLAY : REST) - armAngle) * Math.min(1, dt * 3);
      arm.rotation.y = armAngle;
      // the record only spins once the needle is down, and slows to a stop when paused
      const onRecord = playing && Math.abs(armAngle - PLAY) < 0.08;
      disc.userData.speed = (disc.userData.speed || 0) + ((onRecord ? 1 : 0) - (disc.userData.speed || 0)) * Math.min(1, dt * 2);
      disc.rotation.y -= disc.userData.speed * (RPM / 60) * Math.PI * 2 * dt;
      noteLevel += ((onRecord ? 1 : 0) - noteLevel) * Math.min(1, dt * 1.5);
      age += dt;
      notes.forEach((s, i) => {
        const k = (age * 0.35 + s.userData.phase) % 1;
        s.position.set(-0.03 + Math.sin(k * 5 + i * 2) * 0.05, 0.12 + k * 0.32, -0.02);
        s.material.opacity = noteLevel * Math.sin(k * Math.PI);
        s.visible = noteLevel > 0.01;
      });
    },
  };
}
