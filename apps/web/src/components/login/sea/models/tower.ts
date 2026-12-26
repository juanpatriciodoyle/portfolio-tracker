/**
 * The lighthouse tower: stone outside, with its door, windows, gallery and glass lamp room. Opened up, it shows the
 * stair that winds up its back wall, the landings, the lock that hangs before the father on each floor (drawn by
 * `locks`), the flame the girls keep at the foot and its light climbing to the lamp, and the lantern in his hand.
 */
import * as THREE from 'three';
import { lerp } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { flightRun, floorY, FLOORS, LAMP_HEIGHT, PANEL, panelY, RISE, STAIR, stairAt, STEPS, TOWER, towerRadius } from '../../../../lib/sea/tower';
import { PLACES, ROCK } from '../../../../lib/sea/world';
import { additive, makeLocks } from './locks';
import { blocks, box, cylinder, glowSprite, grain, mesh, planks, rope, standard, type Palette } from './materials';

const BASE = TOWER.base;
const GALLERY = TOWER.gallery;

export interface TowerModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeTower(palette: Palette, halo: THREE.Texture): TowerModel {
  const root = new THREE.Group();
  root.position.set(PLACES.lighthouse, 0, TOWER.z);
  const stone = standard('#ffffff', { map: blocks('#c9c3b6', 24, [3, 2]), roughness: 0.9 });
  const band = standard('#ffffff', { map: blocks('#8a5a4a', 26, [3, 0.4]), roughness: 0.85 });
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.5 });

  // What stands between us and the inside, faded away as it opens.
  const fading: THREE.Material[] = [];
  const fade = <T extends THREE.Material>(material: T): T => {
    const own = material.clone() as T;
    own.transparent = true;
    fading.push(own);
    return own;
  };
  const front = new THREE.Group();
  const shaft = (from: number, to: number, out: number, material: THREE.Material, facing: boolean) =>
    mesh(new THREE.CylinderGeometry(towerRadius(to) + out, towerRadius(from) + out, to - from, 32, 1, true, facing ? -Math.PI / 2 : Math.PI / 2, Math.PI), material, 0, (from + to) / 2, 0);
  front.add(shaft(BASE, GALLERY, 0, fade(stone), true));
  for (const y of [3.7, 6.2]) front.add(shaft(y - 0.35, y + 0.35, 0.015, fade(band), true));
  const door = box(0.62, 1.15, 0.1, fade(standard('#3c2a1d', { map: planks('#7a5636', 5, 29) })), 0.1, BASE + 0.55, towerRadius(BASE + 0.5) - 0.03);
  front.add(door, mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 16, Math.PI), fade(stone), 0.1, BASE + 1.12, towerRadius(BASE + 1.1) + 0.01));
  const warmPane = fade(standard('#8a7a60', { emissive: '#ffb257', emissiveIntensity: 0 }));
  for (const y of [4.6, 6.9]) front.add(box(0.26, 0.46, 0.08, warmPane, 0.35, y, towerRadius(y) - 0.035));
  root.add(front);

  // The plinth, the gallery and its rail, which stay as they are.
  root.add(cylinder(1.75, 1.95, 0.55, stone, 0, ROCK + 0.22, 0, 28), cylinder(1.38, 1.18, 0.22, stone, 0, GALLERY, 0, 32));
  for (let i = 0; i < 22; i += 1) {
    const angle = (i / 22) * Math.PI * 2;
    root.add(cylinder(0.018, 0.018, 0.62, iron, Math.cos(angle) * 1.3, GALLERY + 0.42, Math.sin(angle) * 1.3, 5));
  }
  root.add(mesh(new THREE.TorusGeometry(1.3, 0.032, 6, 48).rotateX(Math.PI / 2), iron, 0, GALLERY + 0.74, 0));

  // The lamp room, its glass, its lamp and its roof.
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc4d8', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false });
  const bulb = standard('#cdd4da', { emissive: palette.lamp, emissiveIntensity: 0.05, roughness: 0.25 });
  root.add(mesh(new THREE.CylinderGeometry(0.78, 0.78, 1.1, 24, 1, true), glass, 0, GALLERY + 0.68, 0));
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    root.add(cylinder(0.022, 0.022, 1.14, iron, Math.cos(angle) * 0.79, GALLERY + 0.68, Math.sin(angle) * 0.79, 5));
  }
  root.add(cylinder(0.2, 0.3, 0.34, iron, 0, GALLERY + 0.3, 0, 12), mesh(new THREE.SphereGeometry(0.34, 20, 16), bulb, 0, LAMP_HEIGHT, 0));
  const roof = standard('#5a2f2a', { metalness: 0.35, roughness: 0.55 });
  root.add(cylinder(0.92, 0.92, 0.12, iron, 0, GALLERY + 1.3, 0, 24), mesh(new THREE.ConeGeometry(1.02, 0.85, 24), roof, 0, GALLERY + 1.78, 0));
  root.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), iron, 0, GALLERY + 2.24, 0), cylinder(0.012, 0.012, 0.45, iron, 0, GALLERY + 2.52, 0, 5));

  // ---------- Inside ----------
  const inside = new THREE.Group();
  root.add(inside);
  // Warmly lit of itself a little: the moon never reaches in here.
  const wall = standard('#8d8172', { map: blocks('#a89e90', 31, [3, 3]), roughness: 1, side: THREE.BackSide, emissive: '#2a1b10', emissiveIntensity: 0.55 });
  inside.add(shaft(BASE - 0.05, GALLERY, 0, wall, false));
  // Where the wall is cut, its thickness.
  const cut = standard('#6c655a', { map: grain('#b9b2a4', 32, 900), roughness: 1, emissive: '#1c130b' });
  for (const side of [-1, 1]) {
    const edge = box(0.11, Math.hypot(GALLERY - BASE, TOWER.foot - TOWER.head), 0.1, cut, (side * (TOWER.foot + TOWER.head)) / 2 - side * 0.05, (BASE + GALLERY) / 2, 0);
    edge.rotation.z = side * Math.atan((TOWER.foot - TOWER.head) / (GALLERY - BASE));
    inside.add(edge);
  }
  const step = standard('#8a8174', { map: grain('#cfc7b8', 33, 1400), roughness: 0.95, emissive: '#1d130b', emissiveIntensity: 0.7 });
  const paving = standard('#5f574c', { map: grain('#b9b2a4', 34, 1600), roughness: 1, emissive: '#130d07' });
  // The floor at the foot, and a landing where each flight ends.
  inside.add(mesh(new THREE.CylinderGeometry(TOWER.foot - 0.02, TOWER.foot - 0.02, 0.04, 40), paving, 0, BASE - 0.02, 0));
  for (let floor = 1; floor < FLOORS; floor += 1) {
    const at = stairAt(floor);
    const out = at.x - PLACES.lighthouse;
    const wide = towerRadius(at.y) - Math.abs(out) + 0.24;
    inside.add(box(wide, 0.13, 0.62, step, out + Math.sign(out) * (wide / 2 - 0.12), at.y - 0.065, at.z - TOWER.z));
  }
  // The stair: flights of stone steps across the back wall, each on its own stringer, with a rail on the near side.
  for (let flight = 0; flight < FLOORS; flight += 1) {
    const [from, to] = [stairAt(flight), stairAt(flight + 0.999)];
    const [x1, x2, z] = [from.x - PLACES.lighthouse, to.x - PLACES.lighthouse, from.z - TOWER.z];
    const tread = new THREE.BoxGeometry(flightRun(flight) * 1.3, STAIR.rise + 0.03, 0.42);
    const slope = new THREE.Vector2(x2 - x1, RISE);
    const stringer = box(slope.length(), 0.11, 0.34, step, (x1 + x2) / 2, floorY(flight + 0.5) - 0.19, z);
    stringer.rotation.z = Math.atan(RISE / (x2 - x1));
    inside.add(stringer);
    const line: [number, number, number][] = [];
    for (let i = 0; i <= STEPS; i += 1) {
      const x = lerp(x1, x2, i / STEPS);
      const y = floorY(flight) + i * STAIR.rise;
      if (i > 0 && i < STEPS) inside.add(mesh(tread, step, x, y - (STAIR.rise + 0.03) / 2, z));
      line.push([x, y + STAIR.rail, z + 0.24]);
      if (i % 4 === 2) inside.add(cylinder(0.012, 0.012, STAIR.rail, iron, x, y + STAIR.rail / 2, z + 0.24, 5));
    }
    inside.add(rope(line, 0.018, iron, 24));
  }

  // The flame the girls keep, and its light going up.
  const flame = glowSprite(halo, palette.warm, 1);
  flame.position.set(0, BASE + 0.32, 0.42);
  const bowl = cylinder(0.16, 0.09, 0.16, iron, 0, BASE + 0.14, 0.42, 14);
  inside.add(flame, bowl);
  const rising = additive(palette.lamp);
  // Behind the stair, so that it never crosses him.
  const climbing = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 10, 1, true), rising, 0, 0, -0.74);
  inside.add(climbing);

  const locks = makeLocks(palette, halo);
  root.add(locks.root);

  // The lantern in his hand.
  const lantern = new THREE.Group();
  const glow = glowSprite(halo, palette.warm, 0.85);
  lantern.add(
    cylinder(0.055, 0.055, 0.1, standard('#ffd99a', { emissive: '#ffc066', emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }), 0, 0, 0, 10),
    cylinder(0.07, 0.07, 0.022, iron, 0, 0.062, 0, 10),
    cylinder(0.07, 0.07, 0.022, iron, 0, -0.062, 0, 10),
    mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), iron, 0, 0.075, 0),
    glow,
  );
  // In the tree from the start, so that the sea's clipping reaches it too.
  root.add(lantern);

  return {
    root,
    set(pose) {
      const { tower, island, time } = pose;
      const open = tower.cut;
      for (const material of fading) {
        material.opacity = 1 - open;
        material.depthWrite = open < 0.02;
      }
      front.visible = open < 0.99;
      inside.visible = open > 0.01;
      const flicker = 1 + Math.sin(time * 11) * 0.06 + Math.sin(time * 27) * 0.04;
      flame.scale.set(0.75 * flicker, flicker, 1);
      flame.material.opacity = tower.flame;
      // The light has climbed as far as the foot of the lock that stands in its way; all the way, to the lamp.
      const up = tower.beam >= FLOORS - 0.001 ? LAMP_HEIGHT : panelY(tower.beam) - PANEL.size / 2;
      const from = BASE + 0.35;
      climbing.scale.y = Math.max(0.001, up - from);
      climbing.position.y = (from + up) / 2;
      rising.opacity = 0.75 * tower.flame * (0.9 + 0.1 * flicker);

      bulb.emissiveIntensity = 0.05 + 3 * island.lit;
      warmPane.emissiveIntensity = 0.9 * island.lit;

      locks.set(pose);

      lantern.visible = tower.lantern.shown > 0.01;
      lantern.scale.setScalar(Math.max(0.001, tower.lantern.shown));
      lantern.position.set(tower.lantern.x - PLACES.lighthouse, tower.lantern.y, tower.lantern.z - TOWER.z - island.z);
      glow.material.opacity = 0.85 * tower.lantern.shown * (0.9 + 0.1 * flicker);
    },
  };
}
