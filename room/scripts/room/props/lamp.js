// lamp.js — the pink desk lamp. Click it to switch the light on/off. It switches itself on
// when the room gets dark and off in full daylight, until a visitor flips it by hand.
import * as THREE from 'three';
import { ROOM, Y } from '../kit.js';

export function buildLamp({ scene, add, cyl, rod, sphere, toon, glowTex, clickable, pad }, { onBubble }) {
  const lamp = new THREE.Group();
  lamp.position.set(-0.85, ROOM.deskY, -1.18);
  scene.add(lamp);
  const LAMP = '#ff7a8a';
  cyl(0.11, 0.13, 0.04, LAMP, [0, 0.02, 0], lamp);
  // short enough that its head stays below the cat on the windowsill, seen from the opening shot
  rod([0, 0.04, 0], [-0.04, 0.4, 0.03], 0.016, LAMP, lamp);
  sphere(0.03, '#2d2b4a', [-0.04, 0.4, 0.03], lamp, 0.006);
  rod([-0.04, 0.4, 0.03], [0.2, 0.5, 0.2], 0.016, LAMP, lamp);
  const headPos = new THREE.Vector3(0.24, 0.48, 0.24);
  const lampTarget = new THREE.Vector3(0.55, 0, 0.45);
  const dir = headPos.clone().sub(lampTarget).normalize();
  const head = add(new THREE.ConeGeometry(0.11, 0.17, 28, 1, true), toon(LAMP, { side: THREE.DoubleSide }), null, lamp, 0.008);
  head.position.copy(headPos);
  head.quaternion.setFromUnitVectors(Y, dir);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1c1' });
  const bulb = sphere(0.045, bulbMat, null, lamp, 0);
  bulb.position.copy(headPos).addScaledVector(dir, -0.07);
  const lampSpot = new THREE.SpotLight('#ffc27a', 9, 5, 0.95, 0.65, 1.6);
  lampSpot.position.copy(bulb.position);
  lamp.add(lampSpot);
  lampSpot.target.position.copy(lampTarget).add(new THREE.Vector3(0, 0.05, 0));
  lamp.add(lampSpot.target);
  const lampGlow = new THREE.PointLight('#ffb36b', 1.6, 3.5, 2);
  lampGlow.position.copy(bulb.position);
  lamp.add(lampGlow);
  const bulbHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffcf8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  bulbHalo.scale.set(0.5, 0.5, 1);
  bulbHalo.position.copy(bulb.position);
  lamp.add(bulbHalo);

  let lampOn = true;
  let byHand = false;
  const setLamp = (on) => {
    lampOn = on;
    lampSpot.intensity = on ? 9 : 0;
    lampGlow.intensity = on ? 1.6 : 0;
    bulbMat.color.set(on ? '#fff1c1' : '#4a4766');
    bulbHalo.visible = on;
  };
  const toggleLamp = () => {
    byHand = true;
    setLamp(!lampOn);
    onBubble?.(lampOn ? 'click ✦ light on' : 'click — cozy mode', bulb);
  };
  lamp.traverse((o) => o.isMesh && clickable(o, 'toggle lamp', toggleLamp, 'lamp'));
  pad(new THREE.CylinderGeometry(0.07, 0.15, 0.4, 12), [-0.02, 0.2, 0.015], lamp, head);
  pad(new THREE.SphereGeometry(0.16, 12, 8), headPos.toArray(), lamp, head);
  return {
    // on after dark or with the curtains closed, off in daylight (until a visitor flips it)
    setLook(l) { if (!byHand && lampOn !== l.lampOn) setLamp(l.lampOn); },
  };
}
