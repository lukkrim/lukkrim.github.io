// room.js — the cozy cel-shaded room in the hero. Scroll drives the camera from a wide
// shot of the room, past the window and the sleeping cat, and finally into the laptop
// screen, which hands off to the page content. The objects themselves live in ./props/.
// The light follows the real sun over San Diego (shared/daylight.js + ./sky-looks.js).
import * as THREE from 'three';
import { createKit, Y } from './kit.js';
import { buildShell } from './props/shell.js';
import { buildOutside } from './props/outside.js';
import { buildDesk, buildBooks, buildPlant } from './props/desk.js';
import { buildLaptop } from './props/laptop.js';
import { buildLamp } from './props/lamp.js';
import { buildMug } from './props/mug.js';
import { buildCat } from './props/cat.js';
import { buildShelf } from './props/shelf.js';
import { buildPullUpBar, buildParallettes } from './props/calisthenics.js';
import { buildCorkBoard, buildPoster, buildStringLights } from './props/wall-decor.js';
import { buildClock } from './props/clock.js';
import { buildCurtains } from './props/curtains.js';
import { buildRecordPlayer } from './props/record-player.js';
import { buildFloorPlant } from './props/floor-plant.js';
import { buildWhiteboard } from './props/whiteboard.js';
import { buildShadows } from './props/shadows.js';
import { buildWindowLight } from './props/window-light.js';
import { lookAt } from './sky-looks.js';
import { onSky, skipAhead } from '../../../shared/daylight.js';
import { onWeather } from '../../../shared/weather.js';
import { reduceMotion } from '../lib/dom.js';

export function createRoom({ canvas, rain, isBooted, onHover, onBubble, onPan, onMusic }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#151634');
  scene.fog = new THREE.Fog('#151634', 7, 16);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);

  // ---------- build the room ----------
  const kit = createKit(scene);
  const shell = buildShell(kit, { onWindow: (glass) => onBubble?.(skipAhead(), glass) });
  const { sillTop } = shell;
  const outside = buildOutside(kit);
  buildDesk(kit);
  const laptop = buildLaptop(kit);
  const lamp = buildLamp(kit, { onBubble });
  const mug = buildMug(kit, { onBubble });
  buildBooks(kit);
  const plant = buildPlant(kit);
  const cat = buildCat(kit, { onBubble, sillTop });
  const shelf = buildShelf(kit, { onBubble });
  const { pullBar } = buildPullUpBar(kit, { onBubble });
  const corner = buildParallettes(kit, { onBubble });
  const board = buildCorkBoard(kit);
  const poster = buildPoster(kit);
  const lights = buildStringLights(kit);
  const clock = buildClock(kit, { onBubble });
  const curtains = buildCurtains(kit, { onBubble });
  const turntable = buildRecordPlayer(kit, { onBubble, onToggle: () => onMusic?.() });
  const monstera = buildFloorPlant(kit, { onBubble });
  const whiteboard = buildWhiteboard(kit);
  buildShadows(kit);
  const windowLight = buildWindowLight(kit);
  const animated = [outside, laptop, mug, plant, cat, shelf, lights, clock, curtains, turntable, monstera];
  const { clickables, pads, named } = kit;

  // ---------- time of day ----------
  // `sky` eases toward `skyGoal`, so skipping ahead plays like a short time-lapse.
  const lit = [shell, outside, lamp, laptop, corner, lights, windowLight];
  const sky = { elev: 0, morning: 0, cloud: 0 }, skyGoal = { elev: 0, morning: 0, cloud: 0 };
  const grey = new THREE.Color();
  function applySky() {
    const l = lookAt(sky.elev, sky.morning);
    // closed curtains block most of the window light; the lamp takes over
    // (they take away more in daylight, when the window is the main light, than at night)
    const shut = curtains.closed();
    const daylit = Math.min(1, Math.max(0, (sky.elev + 6) / 20));
    l.keyI *= 1 - 0.8 * shut;
    l.ambI *= 1 - (0.25 + 0.3 * daylit) * shut;
    l.fillI *= 1 - (0.25 + 0.3 * daylit) * shut;
    l.cornerI *= 1 - 0.4 * shut;
    // real clouds, by day only: greyer light and no sun (at night the cozy sky stays as it is)
    const cloud = sky.cloud * Math.min(1, Math.max(0, (sky.elev + 4) / 6));
    if (cloud > 0) {
      for (const c of [...l.sky, l.bg, l.amb, l.key, l.fill, l.city]) {
        const v = c.r * 0.3 + c.g * 0.5 + c.b * 0.2;
        c.lerp(grey.setRGB(v * 0.95, v, v * 1.08), 0.75 * cloud);
      }
      l.keyI *= 1 - 0.3 * cloud;
      l.sunA *= 1 - cloud;
    }
    // how strong the window's light is on the floor: sunlight, or a little moonlight
    l.patch = (l.sunA * 0.45 + l.moon * 0.12) * (1 - shut);
    l.lampOn = l.elev < 8 || shut > 0.5;
    scene.background.copy(l.bg);
    scene.fog.color.copy(l.bg);
    lit.forEach((p) => p.setLook(l));
  }
  let first = true, lastShut = 0;
  // Rain in the window: whenever the player's rain button is on, and by day also when it is
  // really raining in San Diego. A thin cloud or two still counts as sunny.
  let weather = { rain: 0, cloud: 0 }, rainOn = rain, sunUp = false;
  function setClouds() {
    const raining = rainOn || (sunUp && weather.rain > 0);
    outside.setRain(raining);
    skyGoal.cloud = Math.max(Math.min(1, Math.max(0, (weather.cloud - 0.35) / 0.5)), raining ? 0.8 : 0);
  }
  onWeather((w) => { weather = w; setClouds(); });
  onSky(({ elev, morning, phase }) => {
    skyGoal.elev = elev;
    skyGoal.morning = morning ? 1 : 0;
    sunUp = phase === 'day' || phase === 'golden';
    setClouds();
    if (first) { Object.assign(sky, skyGoal); applySky(); first = false; }
  });
  function stepSky(dt) {
    const de = skyGoal.elev - sky.elev, dm = skyGoal.morning - sky.morning;
    const dc = skyGoal.cloud - sky.cloud;
    if (Math.abs(de) < 0.02 && Math.abs(dm) < 0.002 && Math.abs(dc) < 0.004) return;
    const k = Math.min(1, dt * 2.2);
    sky.elev += de * k;
    sky.morning += dm * k;
    sky.cloud += dc * k;
    applySky();
  }

  // canvas textures use the web fonts, so draw them again once the fonts have loaded
  const redrawAll = () => { laptop.redraw(); board.redraw(); poster.redraw(); clock.redraw(); whiteboard.redraw(); };
  redrawAll();
  Promise.all([
    document.fonts.load('80px "Archivo Black"'),
    document.fonts.load('30px VT323'),
    document.fonts.load('50px Caveat'),
    document.fonts.load('700 30px "Space Grotesk"'),
  ]).then(redrawAll, redrawAll);

  // ---------- camera path ----------
  scene.updateMatrixWorld(true);
  const screenCenter = new THREE.Vector3();
  const screenNormal = new THREE.Vector3();
  laptop.screen.getWorldPosition(screenCenter);
  laptop.screen.getWorldDirection(screenNormal);
  const near = screenCenter.clone().addScaledVector(screenNormal, 0.62);
  const close = screenCenter.clone().addScaledVector(screenNormal, 0.16);
  const posPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.9, 2.25, 3.5),
    new THREE.Vector3(0.9, 2.0, 2.7),
    new THREE.Vector3(-1.5, 1.75, 1.5),
    new THREE.Vector3(-0.35, 1.38, 0.55),
    near,
    close,
  ], false, 'centripetal');
  const lookPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 1.25, -1.0),
    new THREE.Vector3(-0.7, 1.55, -1.5),
    new THREE.Vector3(-0.5, 1.35, -1.45),
    new THREE.Vector3(0.0, 1.05, -1.0),
    screenCenter.clone(),
    screenCenter.clone().addScaledVector(screenNormal, -0.05),
  ], false, 'centripetal');

  // ---------- interaction ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(9, 9);
  const parallax = new THREE.Vector2();
  let hovered = null, hoverText = null;
  // What a point of the canvas lands on: the thing itself first, then the roomier invisible
  // shapes around the thin ones. The window glass gives way to those, being behind them.
  function pick(at) {
    raycaster.setFromCamera(at, camera);
    const hit = raycaster.intersectObjects(clickables, false)[0]?.object;
    if (hit && !hit.userData.behind) return hit;
    return raycaster.intersectObjects(pads, false)[0]?.object || hit || null;
  }
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  });
  canvas.addEventListener('pointerleave', () => pointer.set(9, 9));

  // Swipe / drag to look around. The view turns the way the finger moves:
  // swipe left -> look toward the pull-up bar, swipe right -> look toward the ping-pong shelf.
  // (Vertical swipes stay native page scrolling thanks to `touch-action: pan-y` on the canvas.)
  let pan = 0, panTarget = 0, drag = null, dragged = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, start: panTarget, id: e.pointerId };
    dragged = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!dragged && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) {
      dragged = true;
      canvas.classList.add('dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      onPan?.();
    }
    if (dragged) panTarget = Math.max(-1, Math.min(1, drag.start + (dx / canvas.clientWidth) * 2.4));
  });
  const endDrag = () => { drag = null; canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  // Find what's under the click itself (a tap on a phone comes with no hover before it, so
  // the hover target can't be trusted for touch).
  canvas.addEventListener('click', (e) => {
    if (dragged) { dragged = false; return; } // a drag is not a click
    const r = canvas.getBoundingClientRect();
    const at = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    touched = true;
    pick(at)?.userData.action?.();
  });

  // If nobody has clicked anything after a few seconds, the cat stirs once as a hint
  let touched = reduceMotion, idle = 0;
  function hintOnce(dt) {
    if (touched || !isBooted?.()) return;
    idle += dt;
    if (idle > 6) { touched = true; if (progress < 0.4) cat.nudge(); }
  }

  // screen position of an object, for placing the speech bubble
  function project(obj) {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    v.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  // swipe targets: the pull-up bar on the left, the ping-pong shelf on the right
  const panLeftGoal = new THREE.Vector3(), panRightGoal = new THREE.Vector3();
  pullBar.getWorldPosition(panLeftGoal);
  shelf.paddle.getWorldPosition(panRightGoal);
  panRightGoal.x -= 0.15; // center on the books + paddle, not just the paddle
  // signed horizontal angle (around Y) that turns the look direction toward `goal`
  function yawTo(look, goal) {
    const dx = look.x - camera.position.x, dz = look.z - camera.position.z;
    const ox = goal.x - camera.position.x, oz = goal.z - camera.position.z;
    return Math.atan2(dz * ox - dx * oz, dx * ox + dz * oz);
  }

  // ---------- loop ----------
  let progress = 0, target = 0, running = true, last = performance.now(), time = 0;
  const tmp = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 62 : camera.aspect < 1.2 ? 50 : 40;
    // on tall phone screens, aim the opening shot further left so the calisthenics corner is in frame
    const portrait = camera.aspect < 0.8;
    lookPath.points[0].set(portrait ? -1.25 : -0.3, portrait ? 1.35 : 1.25, -1.0);
    outside.setPortrait(portrait);
    posPath.points[0].set(portrait ? 2.4 : 2.9, 2.25, 3.5);
    lookPath.updateArcLengths();
    posPath.updateArcLengths();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduceMotion) time += dt; // plants, steam and lights hold still under reduced motion

    progress += (target - progress) * Math.min(1, dt * 5);
    if (!Number.isFinite(progress)) progress = target;
    const p = Math.min(0.9995, Math.max(0, progress));
    posPath.getPointAt(p, camera.position);
    lookPath.getPointAt(p, tmp);
    const pf = reduceMotion ? 0 : 1 - Math.min(1, p / 0.85); // parallax fades as we approach the screen
    if (pointer.x < 5) parallax.lerp(pointer, dt * 3);
    else parallax.lerp({ x: 0, y: 0 }, dt * 2);
    camera.position.x += parallax.x * 0.18 * pf;
    camera.position.y += parallax.y * 0.1 * pf;
    // turn the view left/right (yaw around the camera), fading out as we dive into the laptop
    pan += (panTarget - pan) * Math.min(1, dt * 6);
    const panFade = 1 - Math.min(1, Math.max(0, (p - 0.7) / 0.2));
    if (Math.abs(pan) > 0.0005 && panFade > 0) {
      // a full swipe turns exactly far enough to center the pull-up bar (left) or the shelf (right)
      const goal = pan < 0 ? panLeftGoal : panRightGoal;
      const lim = yawTo(tmp, goal);
      const yaw = pan < 0 ? Math.max(0, lim) * -pan : Math.min(0, lim) * pan;
      tmp.sub(camera.position).applyAxisAngle(Y, yaw * panFade).add(camera.position);
    }
    camera.lookAt(tmp);

    // rain, steam, cat, ping-pong ball, plants, string lights, laptop screen, clock, curtains, record
    animated.forEach((a) => a.update(reduceMotion && a === outside ? 0 : dt, time));
    stepSky(dt);
    hintOnce(dt);
    if (curtains.closed() !== lastShut) { lastShut = curtains.closed(); applySky(); }

    // hover
    if (pointer.x < 5 && p < 0.9) {
      const obj = pick(pointer);
      // also refresh when the same thing's label changes (e.g. "close the curtains" -> "open")
      if (obj !== hovered || (obj && obj.userData.label !== hoverText)) {
        hovered = obj;
        hoverText = obj ? obj.userData.label : null;
        canvas.style.cursor = obj ? 'pointer' : '';
        onHover?.(hoverText);
      }
    } else if (hovered) {
      hovered = null;
      canvas.style.cursor = '';
      onHover?.(null);
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return {
    setProgress(v) { target = Math.max(0, Math.min(1, v)); },
    jump(v) { target = progress = Math.max(0, Math.min(1, v)); },
    setRunning(v) {
      if (v === running) return;
      running = v;
      if (v) { last = performance.now(); requestAnimationFrame(frame); }
    },
    setRain(v) { rainOn = v; setClouds(); },
    // press one of the things by name, same as clicking it: time, curtains, lamp, music, cat, projects, research
    act(name) { touched = true; named[name]?.userData.action(); },
    setMusic(on) { turntable.setPlaying(on); },
    nudge(d) { panTarget = Math.max(-1, Math.min(1, panTarget + d)); onPan?.(); },
    project,
  };
}
