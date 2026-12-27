/**
 * Inside the lighthouse: whitewashed brick, worn stone steps up the back wall under a curved rail, the flame the girls keep
 * at the foot with its light climbing to the lamp, and the clock whose weight their crank winds up.
 */
import * as THREE from 'three';
import { lerp } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { flightRun, floorY, FLOORS, LAMP_HEIGHT, PANEL, panelY, RISE, STAIR, stairAt, STEPS, TOWER, towerRadius } from '../../../../lib/sea/tower';
import { PLACES } from '../../../../lib/sea/world';
import { makeClockwork } from './clockwork';
import { additive } from './locks';
import { batch, flameMaterial, flameShape, halfShaft, painted, stretched } from './masonry';
import { glowSprite, mesh, standard, type Palette } from './materials';
import { surface, tiled } from './surfaces';

const { base: BASE, gallery: GALLERY } = TOWER;
/** How deep boots have hollowed a step, and how far its ends are rounded off. */
const WORN = { dip: 0.012, nose: 0.009 } as const;
/** The rail: how far before the middle of the stair it runs, and how far it bows out towards us halfway up a flight. */
const RAIL = { out: 0.24, bow: 0.04, turn: 0.07, thick: 0.024 } as const;
/** Radians of the crank that wind the weight about two thirds of the way, and the drum's share of each. */
const WIND = { climb: 45, drum: 0.6 } as const;

/** A step of stone, hollowed along the middle where they tread and rounded at its ends. */
function tread(wide: number, tall: number, deep: number): THREE.BufferGeometry {
  const shape = new THREE.BoxGeometry(wide, tall, deep, 6, 1, 4);
  const position = shape.attributes.position!;
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) < 0) continue;
    const [x, z] = [position.getX(i) / (wide / 2), position.getZ(i) / (deep / 2)];
    position.setY(i, position.getY(i) - WORN.dip * (1 - z * z) * (1 - 0.5 * x * x) - (Math.abs(x) > 0.99 ? WORN.nose : 0));
  }
  shape.computeVertexNormals();
  return tiled(shape, 0.9);
}

export interface Inside {
  root: THREE.Group;
  set(pose: Pose): void;
}

export function makeInside(palette: Palette, halo: THREE.Texture): Inside {
  const root = new THREE.Group();
  root.name = 'inside';
  // Warmly lit of itself a little: little of the moon reaches in here.
  const wall = painted(surface('brick', '#9f9484', { side: THREE.BackSide, shine: 0.1, bump: 1.5, roughness: 1 }), 0.3);
  wall.emissive.multiply(new THREE.Color('#ffffff').lerp(palette.warm, 0.6));
  const raw = surface('brick', '#85503f', { shine: 0.14 });
  const paving = surface('rock', '#6c645a', { shine: 0.12, roughness: 0.95 });
  const stone = surface('rock', '#968b7b', { shine: 0.15, bump: 0.6, roughness: 0.9 });
  const handrail = surface('wood', '#74502f', { shine: 0.2, roughness: 0.45 });
  const walnut = surface('wood', '#4c331f', { shine: 0.18 });
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.5, emissive: '#0c1015' });
  const brass = standard('#c8a256', { metalness: 0.75, roughness: 0.32, emissive: '#4c3812', emissiveIntensity: 0.6 });
  const dial = standard('#e9e1cc', { emissive: '#5a5038', roughness: 0.5 });
  const cord = standard('#a98e63', { emissive: '#2c2213', roughness: 1 });

  const behind = batch().add(wall, halfShaft(BASE - 0.05, GALLERY, false, 1.5));
  // Where the wall is cut, its thickness of bare brick.
  for (const side of [-1, 1]) {
    const tall = Math.hypot(GALLERY - BASE, TOWER.foot - TOWER.head);
    const lean = side * Math.atan((TOWER.foot - TOWER.head) / (GALLERY - BASE));
    behind.add(raw, tiled(new THREE.BoxGeometry(0.11, tall, 0.1), 1.5), (side * (TOWER.foot + TOWER.head)) / 2 - side * 0.05, (BASE + GALLERY) / 2, 0, [0, 0, lean]);
  }
  behind.add(paving, tiled(new THREE.CylinderGeometry(TOWER.foot - 0.02, TOWER.foot - 0.02, 0.04, 40), 1.2), 0, BASE - 0.02, 0);
  behind.into(root);

  // The stair: flights of stone steps across the back wall, each on its own stringer, with a landing where it ends.
  const stair = batch();
  const flights = Array.from({ length: FLOORS }, (_, flight) => {
    const [from, to] = [stairAt(flight), stairAt(flight + 0.999)];
    const [x1, x2, z] = [from.x - PLACES.lighthouse, to.x - PLACES.lighthouse, from.z - TOWER.z];
    const slope = Math.hypot(x2 - x1, RISE);
    stair.add(stone, tiled(new THREE.BoxGeometry(slope, 0.11, 0.34), 0.9), (x1 + x2) / 2, floorY(flight + 0.5) - 0.19, z, [0, 0, Math.atan(RISE / (x2 - x1))]);
    const step = tread(flightRun(flight) * 1.3, STAIR.rise + 0.03, 0.42);
    for (let i = 1; i < STEPS; i += 1) stair.add(stone, step, lerp(x1, x2, i / STEPS), floorY(flight) + i * STAIR.rise - (STAIR.rise + 0.03) / 2, z);
    return { x1, x2, z };
  });
  for (let floor = 1; floor < FLOORS; floor += 1) {
    const at = stairAt(floor);
    const [out, back] = [at.x - PLACES.lighthouse, at.z - TOWER.z];
    // As far as the wall, where the stair runs: past it, the landing would stick out of the cut tower.
    const wide = Math.sqrt(towerRadius(at.y) ** 2 - back ** 2) - Math.abs(out) + 0.12;
    stair.add(stone, tiled(new THREE.BoxGeometry(wide, 0.13, 0.62), 0.9), out + Math.sign(out) * (wide / 2 - 0.12), at.y - 0.065, back);
  }
  for (const part of stair.into(root)) part.name = 'stair';

  // One rail all the way up, turning on itself at each landing, on iron balusters.
  const way: THREE.Vector3[] = [];
  const irons = batch();
  flights.forEach(({ x1, x2, z }, flight) => {
    const on = (i: number): [number, number, number] => [lerp(x1, x2, i / STEPS), floorY(flight) + i * STAIR.rise + STAIR.rail, z + RAIL.out + RAIL.bow * Math.sin((Math.PI * i) / STEPS)];
    // The last stops short of the gallery's floor, or it would come up through it into the lamp room.
    const under = (i: number) => on(i)[1] < GALLERY - 0.14;
    if (flight === 0) way.push(new THREE.Vector3(...on(0)));
    else way.push(new THREE.Vector3(x1 - Math.sign(x2 - x1) * RAIL.turn, floorY(flight) + STAIR.rail, z + RAIL.out - 0.04));
    for (let i = 2; i < STEPS && under(i); i += 2) way.push(new THREE.Vector3(...on(i)));
    for (let i = 1; i < STEPS && under(i); i += 2) {
      const [x, y, out] = on(i);
      irons.add(iron, new THREE.CylinderGeometry(0.008, 0.008, STAIR.rail, 5), x, y - STAIR.rail / 2, out);
    }
  });
  const curve = new THREE.CatmullRomCurve3(way);
  const rail = stretched(new THREE.TubeGeometry(curve, 110, RAIL.thick, 6, false), curve.getLength() / 1.2, 0.15);
  // At the foot it curls under, round its newel.
  const foot = way[0]!;
  const volute = stretched(new THREE.TorusGeometry(0.058, RAIL.thick, 6, 20, Math.PI * 1.6), 0.3, 0.15).rotateZ(Math.PI / 2);
  const banister = batch().add(handrail, rail).add(handrail, volute, foot.x, foot.y - 0.058, foot.z);
  for (const part of banister.into(root)) part.name = 'rail';
  irons.add(iron, new THREE.CylinderGeometry(0.024, 0.03, STAIR.rail - 0.1, 10), foot.x, BASE + (STAIR.rail - 0.1) / 2, foot.z);
  irons.add(brass, new THREE.SphereGeometry(0.026, 10, 8), foot.x, foot.y - 0.058, foot.z);

  // The flame the girls keep, in its bowl.
  const bowl = [
    [0, -0.075],
    [0.085, -0.075],
    [0.07, -0.05],
    [0.04, -0.035],
    [0.11, 0.01],
    [0.165, 0.075],
    [0.145, 0.08],
    [0.09, 0.035],
    [0, 0.025],
  ] as const;
  irons.add(brass, new THREE.LatheGeometry(bowl.map(([x, y]) => new THREE.Vector2(x, y)), 24), 0, BASE + 0.14, 0.42);
  irons.into(root);
  const burning = mesh(flameShape(), flameMaterial('#ffd488'), 0, BASE + 0.165, 0.42);
  burning.name = 'flame';
  const flame = glowSprite(halo, palette.warm, 1);
  flame.position.set(0, BASE + 0.32, 0.42);
  root.add(burning, flame);

  // Its light going up, behind the stair so that it never crosses him.
  const rising = additive(palette.lamp);
  const climbing = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 10, 1, true), rising, 0, 0, -0.74);
  root.add(climbing);

  const clock = makeClockwork({ wood: walnut, brass, iron, dial, cord });
  root.add(clock.root);
  /** The crank's radians when the tower last stood shut: the weight is wound from there, and let down only unseen. */
  let shut = 0;

  return {
    root,
    set({ tower, island, time }) {
      const flicker = 1 + Math.sin(time * 11) * 0.06 + Math.sin(time * 27) * 0.04;
      flame.scale.set(0.75 * flicker, flicker, 1);
      flame.material.opacity = tower.flame;
      burning.scale.set(2.6 * tower.flame, 2.9 * tower.flame * flicker, 2.6 * tower.flame);
      burning.visible = tower.flame > 0.02;
      // The light has climbed as far as the foot of the lock that stands in its way; all the way, to the lamp.
      const up = tower.beam >= FLOORS - 0.001 ? LAMP_HEIGHT : panelY(tower.beam) - PANEL.size / 2;
      const from = BASE + 0.35;
      climbing.scale.y = Math.max(0.001, up - from);
      climbing.position.y = (from + up) / 2;
      rising.opacity = 0.65 * tower.flame * (0.9 + 0.1 * flicker);

      if (tower.cut < 0.05) shut = island.crank;
      const wound = 1 - Math.exp(-Math.max(0, island.crank - shut) / WIND.climb);
      clock.set(wound, island.crank * WIND.drum, time);
    },
  };
}
