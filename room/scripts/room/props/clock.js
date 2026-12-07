// clock.js — a wall clock that shows the real time in San Diego, next to the cork board.
// When a visitor skips ahead in time (clicking the window), the hands spin forward to the
// moment the sky shows. Click it to hear the real time.
import * as THREE from 'three';
import { ROOM, INK } from '../kit.js';
import { onSky } from '../../../../shared/daylight.js';

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
});
// hours since midnight in San Diego, e.g. 13.5 = 1:30 pm
function sdHours() {
  const p = fmt.formatToParts(new Date());
  const get = (t) => +p.find((x) => x.type === t).value;
  return (get('hour') % 24) + get('minute') / 60 + get('second') / 3600;
}
const sdLabel = () =>
  new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).toLowerCase();

export function buildClock({ scene, cyl, sphere, grad, canvasTex, clickable }, { onBubble }) {
  const clock = new THREE.Group();
  clock.position.set(1.6, 1.62, ROOM.wz + 0.08);
  scene.add(clock);

  // mustard rim (same yellow as the name tag) around a cream face
  const rim = cyl(0.2, 0.2, 0.04, '#ffc94a', [0, 0, 0], clock, 0.008, 40);
  rim.rotation.x = Math.PI / 2;
  const faceTex = canvasTex(256, 256, () => {});
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.168, 40), new THREE.MeshToonMaterial({ map: faceTex, gradientMap: grad }));
  face.position.z = 0.021;
  clock.add(face);

  // hands pivot at the center; each mesh is shifted up so it rotates around its base
  const hand = (w, len, color, z) => {
    const pivot = new THREE.Group();
    pivot.position.z = z;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.004), new THREE.MeshBasicMaterial({ color }));
    m.position.y = len / 2 - 0.015;
    pivot.add(m);
    clock.add(pivot);
    return pivot;
  };
  const hourHand = hand(0.018, 0.1, INK, 0.026);
  const minuteHand = hand(0.011, 0.145, INK, 0.03);
  const secondHand = hand(0.005, 0.15, '#e63946', 0.034);
  sphere(0.013, '#e63946', [0, 0, 0.038], clock, 0);

  // the time on the dial; during a preview it is the previewed moment, otherwise real time
  let previewAt = null;
  onSky(({ clock: at }) => { previewAt = at; });
  let real = sdHours(), sinceRead = 0, shown = null;

  const tellTime = () => onBubble?.(previewAt === null ? `${sdLabel()} in san diego` : `it's really ${sdLabel()} in san diego`, clock);
  [rim, face].forEach((o) => clickable(o, 'what time is it?', tellTime));

  return {
    redraw() { faceTex.userData.redraw(drawFace); },
    update(dt) {
      sinceRead += dt;
      if (sinceRead > 0.25) { real = sdHours(); sinceRead = 0; }
      const target = previewAt ?? real;
      if (shown === null) shown = target;
      // always move forward around the dial, like a time-lapse
      const ahead = (((target - shown) % 12) + 12) % 12;
      if (ahead < 0.01 || ahead > 11.99) shown = target;
      else shown += ahead * Math.min(1, dt * 2.2);
      const h = ((shown % 12) + 12) % 12;
      hourHand.rotation.z = -(h / 12) * Math.PI * 2;
      minuteHand.rotation.z = -((h * 60) % 60) / 60 * Math.PI * 2;
      secondHand.rotation.z = -Math.floor((real * 3600) % 60) / 60 * Math.PI * 2; // ticks once a second
    },
  };
}

function drawFace(ctx, w) {
  const c = w / 2;
  ctx.fillStyle = '#fbf6ea';
  ctx.fillRect(0, 0, w, w);
  ctx.fillStyle = INK;
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i / 60) * Math.PI * 2);
    ctx.fillRect(major ? -3 : -1.5, -c + 8, major ? 6 : 3, major ? 18 : 8);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '38px "Archivo Black", Impact, sans-serif';
  [['12', 0, -78], ['3', 80, 0], ['6', 0, 80], ['9', -80, 0]].forEach(([t, x, y]) => ctx.fillText(t, c + x, c + y));
  ctx.fillStyle = '#6a5acd';
  ctx.font = '600 30px Caveat, cursive';
  ctx.fillText('san diego', c, c + 42);
}
