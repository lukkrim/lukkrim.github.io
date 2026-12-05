// outside.js — what you see through the window: sky, sun, moon, stars, city skyline, rain.
// setLook() repaints it for the time of day (see sky-looks.js).
import * as THREE from 'three';
import { rand } from '../kit.js';

export function buildOutside({ scene, canvasTex, glowTex }) {
  // Only a band around the middle of the sky shows through the window, so by day the
  // horizon color (`hz`) is pulled up into that band; at night it stays at the bottom.
  const skyColors = ['#0a0b24', '#26215a', '#6a4a8a'];
  let hz = 1;
  const paintSky = (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, skyColors[0]);
    g.addColorStop(0.55 * hz, skyColors[1]);
    g.addColorStop(hz, skyColors[2]);
    g.addColorStop(1, skyColors[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  const skyTex = canvasTex(64, 256, paintSky);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  sky.position.set(-1, 3, -9);
  scene.add(sky);

  // ---------- moon ----------
  const moonParts = [];
  const moonMat = (color) => {
    const m = new THREE.MeshBasicMaterial({ color, fog: false, transparent: true });
    moonParts.push(m);
    return m;
  };
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), moonMat('#fff3d1'));
  moon.position.set(-5.0, 2.15, -8.8);
  scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  moonGlow.scale.set(3.2, 3.2, 1);
  moonGlow.position.copy(moon.position).add(new THREE.Vector3(0, 0, 0.01));
  scene.add(moonGlow);
  moonParts.push(moonGlow.material);
  // craters
  [[-0.1, 0.12, 0.08], [0.14, -0.05, 0.06], [-0.05, -0.18, 0.045]].forEach(([x, y, r]) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r, 20), moonMat('#ecdcb4'));
    c.position.set(moon.position.x + x, moon.position.y + y, moon.position.z + 0.02);
    scene.add(c);
  });

  // ---------- sun (sits behind the skyline at golden hour, climbs out of view by midday) ----------
  const sunMat = new THREE.MeshBasicMaterial({ color: '#ffd27a', fog: false, transparent: true, opacity: 0 });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), sunMat);
  sun.position.set(-3.8, 1.8, -8.85);
  scene.add(sun);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunGlow.scale.set(5.5, 5.5, 1);
  sunGlow.position.copy(sun.position).add(new THREE.Vector3(0, 0, 0.01));
  scene.add(sunGlow);

  // ---------- stars ----------
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 260; i++) starPos.push(rand(-12, 10), rand(1, 9), -8.9);
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.035, fog: false, transparent: true, opacity: 0.9 }));
  scene.add(stars);

  // ---------- city skyline with lit windows ----------
  const cityMat = new THREE.MeshBasicMaterial({ color: '#17153a', fog: false });
  const lightsPos = [];
  for (let x = -7; x < 5; x += rand(0.45, 0.9)) {
    const w = rand(0.35, 0.8), h = rand(0.7, 2.4), z = rand(-7.6, -6.2); // low enough to leave sky in the top of the window
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), cityMat);
    b.position.set(x, h / 2 - 0.4, z);
    scene.add(b);
    for (let wy = 0.1; wy < h - 0.6; wy += 0.22)
      for (let wx = -w / 2 + 0.1; wx < w / 2 - 0.05; wx += 0.14)
        if (Math.random() < 0.28) lightsPos.push(x + wx, wy - 0.2, z + 0.21);
  }
  const cityLightsGeo = new THREE.BufferGeometry();
  cityLightsGeo.setAttribute('position', new THREE.Float32BufferAttribute(lightsPos, 3));
  const cityLights = new THREE.Points(cityLightsGeo, new THREE.PointsMaterial({ color: '#ffd27a', size: 0.06, fog: false, transparent: true }));
  scene.add(cityLights);

  // ---------- rain (only visible through the window — the walls and ceiling hide the rest) ----------
  const RAIN_N = 520;
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSpeed = new Float32Array(RAIN_N);
  for (let i = 0; i < RAIN_N; i++) {
    const x = rand(-3.5, 1.8), y = rand(-0.5, 5), z = rand(-5.5, -1.8);
    rainPos.set([x, y, z, x - 0.02, y - 0.18, z], i * 6);
    rainSpeed[i] = rand(4.5, 7);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#b7c6ff', transparent: true, opacity: 0.5, fog: false }));
  scene.add(rain);

  let starLevel = 1;

  return {
    setRain(v) { rain.visible = v; },
    setLook(l) {
      l.sky.forEach((c, i) => { skyColors[i] = '#' + c.getHexString(); });
      hz = l.hz;
      skyTex.userData.redraw(paintSky);
      moonParts.forEach((m) => { m.opacity = l.moon; });
      starLevel = l.stars;
      stars.visible = starLevel > 0.01;
      sunMat.color.copy(l.sun);
      sunMat.opacity = l.sunA;
      sunGlow.material.color.copy(l.sun);
      sunGlow.material.opacity = l.sunA * 0.9;
      sun.position.y = sunGlow.position.y = 1.75 + Math.max(0, l.elev) * 0.08;
      cityMat.color.copy(l.city);
      cityLights.material.opacity = l.cityLights;
      cityLights.visible = l.cityLights > 0.01;
    },
    update(dt, time) {
      if (rain.visible) {
        const a = rainGeo.attributes.position.array;
        for (let i = 0; i < RAIN_N; i++) {
          const d = rainSpeed[i] * dt;
          a[i * 6 + 1] -= d;
          a[i * 6 + 4] -= d;
          if (a[i * 6 + 4] < -0.6) {
            const y = 5 + Math.random();
            a[i * 6 + 1] = y;
            a[i * 6 + 4] = y - 0.18;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      stars.material.opacity = (0.75 + Math.sin(time * 2) * 0.15) * starLevel;
    },
  };
}
