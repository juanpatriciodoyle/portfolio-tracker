/**
 * The home shore: the house (`house.ts`, with its kitchen in `kitchen.ts`), its porch lamps, the jetty with a lantern for
 * every trip won, the washing line, the chopping block, the asado on its iron cross over the fire, and whatever the
 * mother has in her hands or arms (the tray and what they eat from it are in `meal.ts`). For the weather: snow, a board
 * round the fire, coffee with cuñapés and a shirt the wind takes.
 */
import * as THREE from 'three';
import { HOME_ROCKS, homeHeight, restingAt } from '../../../../lib/sea/ground';
import { LAMP_TIMES } from '../../../../lib/sea/mother';
import type { Pose } from '../../../../lib/sea/pose';
import { smooth } from '../../../../lib/sea/math';
import { BEACH, BLOCK_Z, PLACES } from '../../../../lib/sea/world';
import { waveHeight } from '../../../../lib/sea/water';
import { box, caustics, cylinder, dice, glowSprite, mesh, noise, rope, standard, type Palette } from './materials';
import { makeAsado } from './asado';
import { makeFire } from './fire';
import { CHIMNEY_TOP, FLOOR, makeHouse, ROOF } from './house';
import { makeKitchen } from './kitchen';
import { inArms } from './meal';
import { makePerson, type PersonModel } from './person';
import { rockShape, submerged } from './stone';
import { surface, tiled } from './surfaces';
import { board, grained, joiner } from './timber';

/** Where the stake goes in, from the middle of the fire. */
const ASADO = { x: 0.08, z: -0.44 } as const;

function land(palette: Palette, time: { value: number }): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(56, 16.5, 230, 84);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  const colors = new Float32Array(position.count * 3);
  const uv = geometry.attributes.uv!;
  const sand = new THREE.Color('#8d7658');
  const grass = new THREE.Color('#33402f');
  const stone = new THREE.Color('#66645f');
  const moonlit = palette.moon.clone().lerp(new THREE.Color('#ffffff'), 0.7);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) - 14;
    const z = position.getZ(i) - 5.75;
    // Towards the glass it eases into the water and falls away to the sea bed.
    const roll = smooth(0.35, 1.4, z);
    // Soft heaps, none small or sharp enough to crumple the light: the grain is in the sand's own picture.
    const bumps = (noise(x * 1.7, z * 2.1, 6) - 0.5) * 0.05 + Math.sin(x * 0.7 + z * 1.3) * 0.03;
    const jut = roll * (1 - smooth(1.8, 2.5, z)) * (noise(x * 0.6, roll * 3, 2) - 0.5) * 0.18;
    const y = homeHeight(x, z) + bumps * (1 - roll);
    position.setXYZ(i, x, y, z + jut);
    // Height counts too, or on the bank the grains would stretch into streaks.
    uv.setXY(i, x / 1.6, (z - y) / 1.6);
    const green = smooth(2.2, 4.5, -z) * smooth(2, 5, -x);
    // The deeper under water, the darker, and bare rock under the sand; wet and dark along the water's edge.
    const deep = 1 - smooth(0.02, 2, -y) * 0.9;
    const wet = 0.7 + 0.3 * smooth(0.02, 0.2, y);
    const patch = 0.82 + noise(x * 0.9, z * 1.3, 11) * 0.22 + noise(x * 3.5, z * 3.5, 5) * 0.14;
    const color = sand.clone().lerp(grass, green).lerp(stone, smooth(0.15, 0.9, -y)).multiplyScalar(patch * deep * wet).multiply(moonlit);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return mesh(geometry, caustics(surface('sand', '#ffffff', { vertexColors: true, roughness: 1, bump: 1 }), time));
}

/** The rocks of the shore, and pebbles along the water's edge and up the sand. */
function shore(random: () => number, time: { value: number }): THREE.Group {
  const group = new THREE.Group();
  const stones = joiner();
  const shingle = caustics(surface('rock', '#5d574d', { vertexColors: true, roughness: 0.92, bump: 1.3 }), time);
  for (const rock of HOME_ROCKS) {
    const shape = rockShape(rock.radius, Math.floor(random() * 900), rock.radius > 0.8 ? 7 : 5);
    shape.rotateY(random() * 6).translate(rock.x, restingAt(rock, homeHeight), rock.z);
    stones.add(shingle, submerged(shape));
  }
  /** Where something stands on the sand. */
  const taken = [
    [PLACES.fire, 0, 0.75],
    [PLACES.fire + 0.62, 0.43, 0.35],
    [PLACES.chopping, BLOCK_Z, 0.4],
    [PLACES.line + 0.05, 0.15, 0.35],
  ] as const;
  for (let i = 0; i < 130; i += 1) {
    const x = -13.5 + random() * 15;
    const z = i < 90 ? 0.35 + random() * 0.65 : -1.1 + random() * 1.4;
    const radius = 0.018 + random() ** 2 * 0.05;
    if (taken.some(([at, deep, room]) => Math.hypot(x - at, z - deep) < room)) continue;
    const shape = rockShape(radius, i * 7 + 3, 1, 0.3).translate(x, homeHeight(x, z) + radius * 0.3, z);
    stones.add(shingle, submerged(shape), 0.7 + random() * 0.75);
  }
  stones.build(group);
  return group;
}

/** The end of a sawn log, facing +z, with its rings; or so much of it, `sweep` radians round from `from`. */
function sawnEnd(radius: number, from = 0, sweep = Math.PI * 2): THREE.BufferGeometry {
  const around = 14;
  const geometry = new THREE.RingGeometry(0.001, radius, around, 4, from, sweep);
  const colours = new Float32Array(geometry.attributes.position!.count * 3);
  for (let i = 0; i < geometry.attributes.position!.count; i += 1) {
    const ring = Math.floor(i / (around + 1));
    colours.fill(ring === 4 ? 0.55 : ring % 2 ? 0.76 : 1.08, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/**
 * A length split from a log, lying along z with the log's heart at the origin: bark round its back, from angle 0 to
 * `sweep`, and pale wood on its two split faces and at both sawn ends.
 */
function split(radius: number, length: number, sweep: number): { bark: THREE.BufferGeometry; pale: THREE.BufferGeometry[] } {
  // The cylinder's own angles start a quarter turn from the ring's.
  const bark = new THREE.CylinderGeometry(radius, radius, length, 6, 1, true, Math.PI / 2, sweep).rotateX(Math.PI / 2);
  const face = (turn: 1 | -1) => new THREE.PlaneGeometry(radius, length).rotateX((turn * Math.PI) / 2).translate(radius / 2, 0, 0);
  return {
    bark: tiled(bark, 0.4),
    pale: [
      tiled(face(1), 0.4),
      tiled(face(-1).rotateZ(sweep), 0.4),
      sawnEnd(radius, 0, sweep).translate(0, 0, length / 2),
      sawnEnd(radius, Math.PI - sweep, sweep).rotateY(Math.PI).translate(0, 0, -length / 2),
    ],
  };
}

/** A cheese roll, lumpy and cracked, browned on top. */
function cunape(seed: number): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(0.045, 14, 10);
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  const [gold, brown] = [new THREE.Color('#e0ae58'), new THREE.Color('#9c5a1c')];
  const point = new THREE.Vector3();
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const lump = noise(point.x * 55 + seed, point.y * 55, point.z * 55);
    point.multiplyScalar(0.9 + lump * 0.22);
    point.y *= 0.74;
    position.setXYZ(i, point.x, point.y, point.z);
    const top = smooth(0.005, 0.032, point.y + (noise(point.x * 80, point.z * 80, seed) - 0.5) * 0.03);
    colour.copy(gold).lerp(brown, top * 0.85).multiplyScalar(0.88 + lump * 0.3).toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function tree(x: number, z: number, tall: number, material: THREE.Material, trunk: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0.4, z);
  group.add(cylinder(0.07, 0.11, tall * 0.3, trunk, 0, tall * 0.15, 0, 7));
  for (let i = 0; i < 4; i += 1) {
    const part = i / 4;
    group.add(mesh(new THREE.ConeGeometry(tall * (0.22 - part * 0.13), tall * 0.34, 9), material, 0, tall * (0.36 + part * 0.62), 0));
  }
  return group;
}

function fish(): THREE.Group {
  const group = new THREE.Group();
  const scales = standard('#9fb0bd', { metalness: 0.45, roughness: 0.35, emissive: '#43525e', emissiveIntensity: 0.6 });
  const trunk = mesh(new THREE.SphereGeometry(0.12, 12, 10), scales);
  trunk.scale.set(1.5, 0.62, 0.42);
  const tail = mesh(new THREE.ConeGeometry(0.085, 0.12, 3), scales, -0.22, 0, 0);
  tail.rotation.z = -Math.PI / 2;
  tail.scale.z = 0.25;
  group.add(trunk, tail, mesh(new THREE.SphereGeometry(0.016, 6, 6), standard('#111111'), 0.12, 0.02, 0.045));
  return group;
}

/** A headland against the sky, its ridge a smooth line. */
function hills(ridge: [number, number][], color: string, z: number): THREE.Mesh {
  const shape = new THREE.Shape();
  // Cut off at the waterline: below it the glass would show them standing in the sea.
  shape.moveTo(ridge[0]![0], -0.1);
  shape.lineTo(...ridge[0]!);
  shape.splineThru(ridge.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.lineTo(ridge[ridge.length - 1]![0], -0.1);
  return mesh(new THREE.ShapeGeometry(shape, 48), new THREE.MeshBasicMaterial({ color }), 0, 0, z);
}

export interface HomeModel {
  /** The light of the fire she cooks on: it casts shadows. */
  blaze: THREE.PointLight;
  root: THREE.Group;
  mother: PersonModel;
  /** Where the chimney smoke and the fire's sparks start, in the root's own metres. */
  chimney: THREE.Vector3;
  fire: THREE.Vector3;
  set(pose: Pose): void;
}

export function makeHome(palette: Palette, halo: THREE.Texture): HomeModel {
  const root = new THREE.Group();
  const random = dice(21);
  const darkWood = standard('#4a321f', { roughness: 0.8 });
  const oldWood = standard('#6d5338', { roughness: 0.95 });
  const planking = surface('wood', '#6d5338', { vertexColors: true, roughness: 0.95 });
  const piling = surface('wood', '#4a321f', { vertexColors: true, roughness: 0.8 });
  const pine = standard('#1c2b26', { roughness: 1 });
  const trunk = standard('#2e221a', { roughness: 1 });
  const shade = () => 0.8 + random() * 0.36;

  const sea = { value: 0 };
  root.add(land(palette, sea), shore(random, sea));

  // The jetty: boards on posts that go down into the water.
  const timbers = joiner();
  for (let x = -0.4; x < 3.2; x += 0.3) {
    timbers.add(planking, board(random, [0.27, 0.07, 1.22 + random() * 0.07], 2, 0.012, 0.007).translate(x, 0.45 + (random() - 0.5) * 0.012, (random() - 0.5) * 0.02), shade());
  }
  for (const z of [-0.5, 0.5]) timbers.add(piling, board(random, [3.7, 0.08, 0.08]).translate(1.36, 0.375, z), 0.9);
  for (const x of [0.3, 1.8, 3.05]) {
    for (const z of [-0.55, 0.55]) timbers.add(piling, grained(new THREE.CylinderGeometry(0.075, 0.09, 3, 9), 1).translate(x, -1.02, z), shade());
    timbers.add(piling, grained(new THREE.CylinderGeometry(0.08, 0.082, 0.2, 9), 1).translate(x, 0.58, -0.55), shade());
  }
  // The washing line's posts.
  const [from, to] = [PLACES.line - 0.95, PLACES.line + 1.35];
  for (const x of [from, to]) timbers.add(planking, grained(new THREE.CylinderGeometry(0.045, 0.06, 1.7, 8), 1).translate(x, BEACH + 0.85, -0.45), shade());
  timbers.build(root);
  root.add(rope([[0.3, 0.66, -0.55], [1.05, 0.5, -0.55], [1.8, 0.66, -0.55], [2.4, 0.52, -0.55], [3.05, 0.66, -0.55]], 0.018, standard('#a68d60')));

  // The house on its posts, and the kitchen in it.
  const { root: house, door, shutters, attic } = makeHouse(random);
  const kitchen = makeKitchen(random);
  house.add(kitchen.root);
  root.add(house);
  const chimney = new THREE.Vector3(...CHIMNEY_TOP);

  // The porch lamps she lights.
  const lamps = [-1.65, -0.1, 2.14].map((x) => {
    const glass = standard('#f5e6c4', { emissive: '#ffb04f', emissiveIntensity: 0, roughness: 0.4 });
    const body = box(0.13, 0.18, 0.13, glass, x, FLOOR + 1.67, 1.2);
    const cap = mesh(new THREE.ConeGeometry(0.13, 0.08, 4), darkWood, x, FLOOR + 1.8, 1.2);
    const shine = glowSprite(halo, palette.warm, 1.15);
    shine.position.set(x, FLOOR + 1.67, 1.3);
    house.add(cylinder(0.008, 0.008, 0.12, darkWood, x, FLOOR + 1.88, 1.2, 4), body, cap, shine);
    return { glass, shine };
  });
  const porchLight = new THREE.PointLight(palette.warm, 0, 9, 1.4);
  porchLight.position.set(0, FLOOR + 1.45, 1.55);
  const windowLight = new THREE.PointLight(palette.warm, 7, 8, 1.6);
  windowLight.position.set(0, FLOOR + 1.1, 1.0);
  house.add(porchLight, windowLight);
  const windowGlow = [-1.28, 1.12].map((x, index) => {
    const shine = glowSprite(halo, palette.warm, index ? 1.4 : 2.2);
    shine.position.set(x, index ? FLOOR + 1.6 : FLOOR + 1.12, 0.5);
    house.add(shine);
    return shine;
  });

  // The washing line.
  root.add(rope([[from, BEACH + 1.66, -0.45], [(from + to) / 2, BEACH + 1.56, -0.45], [to, BEACH + 1.66, -0.45]], 0.01, standard('#cbbd96', { emissive: '#cbbd96', emissiveIntensity: 0.15 })));
  const shirts = [
    ['#e8e2d4', -0.65],
    ['#9db8d8', 0.05],
    ['#d9b978', 0.75],
  ].map(([color, offset]) => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.13, 0);
    for (const [x, y] of [
      [-0.3, -0.12],
      [-0.23, -0.24],
      [-0.16, -0.19],
      [-0.17, -0.58],
      [0.17, -0.58],
      [0.16, -0.19],
      [0.23, -0.24],
      [0.3, -0.12],
      [0.13, 0],
    ] as const) {
      shape.lineTo(x, y);
    }
    shape.quadraticCurveTo(0, -0.08, -0.13, 0);
    const geometry = tiled(new THREE.ShapeGeometry(shape), 0.3);
    const material = surface('cloth', color as string, { shine: 0.14, roughness: 1, side: THREE.DoubleSide });
    const shirt = mesh(geometry, material, PLACES.line + (offset as number) + 0.2, BEACH + 1.59, -0.43);
    root.add(shirt);
    return shirt;
  });
  const basket = new THREE.Group();
  basket.position.set(PLACES.line + 0.05, BEACH, 0.15);
  const wicker = surface('cloth', '#a5824f', { repeat: [5, 1.5], bump: 1.6, roughness: 0.9 });
  basket.add(cylinder(0.27, 0.2, 0.26, wicker, 0, 0.13, 0, 14), mesh(new THREE.TorusGeometry(0.27, 0.025, 6, 20).rotateX(Math.PI / 2), wicker, 0, 0.26, 0));
  basket.add(mesh(new THREE.SphereGeometry(0.19, 10, 8), surface('cloth', '#cfd8e2', { repeat: [3, 2] }), 0, 0.22, 0));
  root.add(basket);

  // The chopping block, the woodpile and the log under the axe.
  const block = PLACES.chopping;
  /** The stacked wood keeps its own place, clear of the oven. */
  const woodpile = -10.75;
  const pile = joiner();
  const bark = surface('rock', '#4a3524', { vertexColors: true, roughness: 1, bump: 1.6 });
  const sawn = surface('wood', '#b9915f', { vertexColors: true });
  pile.add(bark, tiled(new THREE.CylinderGeometry(0.27, 0.3, 0.5, 14, 1, true), 0.45).translate(block, BEACH + 0.25, BLOCK_Z));
  pile.add(sawn, sawnEnd(0.27).rotateX(-Math.PI / 2).translate(block, BEACH + 0.5, BLOCK_Z));
  for (const [x, y] of [
    [0, 0.09],
    [0.19, 0.09],
    [0.38, 0.09],
    [0.095, 0.25],
    [0.285, 0.25],
    [0.19, 0.41],
  ] as const) {
    const length = 0.56 + random() * 0.08;
    pile.add(bark, tiled(new THREE.CylinderGeometry(0.092, 0.092, length, 10, 1, true), 0.4).rotateX(Math.PI / 2).translate(woodpile + x, BEACH + y, -0.75), shade());
    pile.add(sawn, sawnEnd(0.092).translate(woodpile + x, BEACH + y, -0.75 + length / 2), shade());
  }
  pile.build(root);
  const rough = surface('rock', '#4a3524', { repeat: [2, 1], roughness: 1, bump: 1.6 });
  const cut = surface('wood', '#b9915f');
  const log = cylinder(0.11, 0.12, 0.3, rough, block, BEACH + 0.67, BLOCK_Z, 11);
  const halves = [-1, 1].map((side) => {
    const half = mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.3, 9, 1, false, side < 0 ? Math.PI : 0, Math.PI), cut, block, BEACH + 0.67, BLOCK_Z);
    root.add(half);
    return { half, side };
  });
  root.add(log);

  // The fire: stones, logs and embers, and behind them the ribs on an iron cross leaning over the heat.
  const hearth = new THREE.Group();
  hearth.position.set(PLACES.fire, BEACH, 0.05);
  const ring = joiner();
  const hearthstone = surface('rock', '#534e47', { vertexColors: true, roughness: 0.95, bump: 1.2 });
  for (let i = 0; i < 11; i += 1) {
    const angle = (i / 11) * Math.PI * 2;
    const rock = rockShape(0.11 + random() * 0.045, i * 13 + 5, 2, 0.35).rotateY(random() * 6);
    ring.add(hearthstone, rock.translate(Math.cos(angle) * 0.46, 0.045, Math.sin(angle) * 0.34), shade());
  }
  ring.build(hearth);
  for (const turn of [0.4, -0.5, 1.5]) {
    const stick = cylinder(0.045, 0.05, 0.56, standard('#32211a', { emissive: '#7a2a08', emissiveIntensity: 0.4 }), 0, 0.09, 0, 7);
    stick.rotation.set(Math.PI / 2 - 0.2, turn, 0);
    hearth.add(stick);
  }
  const embers = surface('rock', '#ff7a2a', { repeat: [1.5, 1.5], emissive: '#ff5a10', emissiveIntensity: 1.3 });
  embers.emissiveMap = embers.map;
  const bed = mesh(new THREE.CircleGeometry(0.34, 20), embers, 0, 0.035, 0);
  bed.rotation.x = -Math.PI / 2;
  hearth.add(bed);
  const flames = makeFire();
  hearth.add(flames.root);
  const iron = standard('#2a2d31', { metalness: 0.75, roughness: 0.45 });
  const asado = makeAsado(halo);
  asado.root.position.set(ASADO.x, -0.04, ASADO.z);
  hearth.add(asado.root);
  // Brine in a bottle, for basting.
  const brine = standard('#9fc7b4', { transparent: true, opacity: 0.75, roughness: 0.15, emissive: '#2f5548', emissiveIntensity: 0.5 });
  hearth.add(cylinder(0.055, 0.06, 0.2, brine, -0.62, 0.1, 0.22, 10), cylinder(0.022, 0.035, 0.07, brine, -0.62, 0.23, 0.22, 8), cylinder(0.022, 0.022, 0.035, oldWood, -0.62, 0.285, 0.22, 8));
  const fireLight = new THREE.PointLight('#ff8c3a', 8, 9, 1.5);
  fireLight.position.set(0, 0.42, 0.72);
  const fireGlow = glowSprite(halo, '#ff7a22', 2.6);
  fireGlow.position.set(0, 0.3, 0.1);
  hearth.add(fireLight, fireGlow);
  root.add(hearth);
  const fire = new THREE.Vector3(PLACES.fire, BEACH + 0.45, 0.05);

  // A lantern on the jetty for every trip they have won.
  const trips = [-0.2, 0.6, 1.4, 2.2, 3].map((x) => {
    const light = new THREE.Group();
    light.position.set(x, 0.49, -0.55);
    const glass = standard('#ffe6b4', { emissive: '#ffb04f', emissiveIntensity: 1.8, roughness: 0.4 });
    const shine = glowSprite(halo, palette.warm, 0.85);
    shine.position.y = 0.13;
    light.add(box(0.11, 0.15, 0.11, glass, 0, 0.12, 0), mesh(new THREE.ConeGeometry(0.1, 0.07, 4), darkWood, 0, 0.23, 0), box(0.14, 0.03, 0.14, darkWood, 0, 0.03, 0), shine);
    root.add(light);
    return { light, shine };
  });

  // Trees behind, and a dark headland further back.
  for (const [x, z, tall] of [
    [-13.6, -5.5, 3.6],
    [-15.4, -7.5, 4.6],
    [-12.3, -8, 3.1],
    [-2.2, -7.5, 2.8],
    [-0.8, -9, 3.4],
    [-18, -6, 4],
    [-20.5, -8.5, 5],
  ] as const) {
    root.add(tree(x, z, tall, pine, trunk));
  }
  // Hills against the sky, which warm as the sun comes up behind them.
  const ridges = [
    { night: '#132139', day: '#6a4a66', mesh: hills([[-70, 5], [-44, 8.4], [-30, 5.6], [-19, 7.2], [-6, 3.4], [4, 1.4], [13, 0]], '#132139', -34) },
    { night: '#0a1424', day: '#3d2a44', mesh: hills([[-60, 4.2], [-34, 5.4], [-23, 3.2], [-15, 4.1], [-7, 1.8], [-1, 0.9], [4, 0]], '#0a1424', -16) },
  ].map(({ night, day, mesh: hill }) => {
    root.add(hill);
    return { material: hill.material as THREE.MeshBasicMaterial, night: new THREE.Color(night), day: new THREE.Color(day) };
  });

  // The mother, and what she picks up.
  const mother = makePerson('mother', palette, palette.dress);
  root.add(mother.root);
  const inHand = (part: THREE.Object3D) => {
    mother.hands.right.add(part);
    return part;
  };
  const axe = new THREE.Group();
  axe.add(cylinder(0.022, 0.026, 0.72, oldWood, 0, -0.3, 0, 7));
  axe.add(box(0.2, 0.13, 0.04, standard('#9aa3ad', { metalness: 0.8, roughness: 0.35, emissive: '#3b4249' }), 0.08, -0.62, 0));
  inHand(axe);
  const rod = new THREE.Group();
  rod.rotation.z = 0.55;
  rod.add(cylinder(0.008, 0.022, 2.3, oldWood, 0, -1.08, 0, 6));
  inHand(rod);
  const tip = new THREE.Object3D();
  tip.position.set(0, -2.23, 0);
  rod.add(tip);
  const taper = new THREE.Group();
  taper.rotation.z = 2.3;
  taper.add(cylinder(0.01, 0.014, 0.6, oldWood, 0, -0.26, 0, 5));
  const wick = glowSprite(halo, '#ffc36b', 0.34);
  wick.position.set(0, -0.6, 0);
  taper.add(wick);
  inHand(taper);
  const brush = new THREE.Group();
  brush.add(cylinder(0.012, 0.014, 0.34, oldWood, 0, -0.15, 0, 5), cylinder(0.035, 0.012, 0.09, standard('#cbbd96', { emissive: '#cbbd96', emissiveIntensity: 0.2 }), 0, -0.35, 0, 8));
  inHand(brush);
  const washing = box(0.3, 0.26, 0.05, surface('cloth', '#cdd9e6', { shine: 0.1 }), 0.02, -0.14, 0);
  inHand(washing);
  const blanket = new THREE.Group();
  const wool = surface('cloth', '#9a6a45', { repeat: [2, 1], bump: 1.4, shine: 0.16, roughness: 1 });
  blanket.add(box(0.5, 0.2, 0.34, wool, 0.1, 0.05, -0.15), box(0.46, 0.07, 0.3, surface('cloth', '#c9b79a', { repeat: [2, 1], shine: 0.14, roughness: 1 }), 0.1, 0.19, -0.15));
  inHand(blanket);

  // A lamp to watch by, a shovel for the snow, the paper lantern before she lets it go, and a spoon for the pot.
  const brass = standard('#b98a3c', { roughness: 0.35, metalness: 0.75, emissive: '#5c3d0e', emissiveIntensity: 0.5 });
  const lamp = new THREE.Group();
  const lampShine = glowSprite(halo, palette.warm, 1.6);
  lampShine.position.y = -0.2;
  lamp.add(
    mesh(new THREE.ConeGeometry(0.08, 0.05, 8), brass, 0, -0.1, 0),
    mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.12, 10), new THREE.MeshBasicMaterial({ color: palette.lamp, toneMapped: false }), 0, -0.19, 0),
    cylinder(0.07, 0.06, 0.03, brass, 0, -0.27, 0, 8),
    lampShine,
  );
  inHand(lamp);
  const shovel = new THREE.Group();
  shovel.rotation.z = 0.4;
  shovel.add(cylinder(0.018, 0.02, 0.9, oldWood, 0, -0.36, 0, 6), box(0.24, 0.2, 0.025, standard('#8d97a1', { metalness: 0.7, roughness: 0.4, emissive: '#30363c' }), 0, -0.88, 0));
  inHand(shovel);
  const sending = new THREE.Group();
  const lit = new THREE.MeshStandardMaterial({ color: '#ffe3b0', emissive: '#ff9a3c', emissiveIntensity: 1.1, roughness: 1 });
  const sendingShine = glowSprite(halo, '#ffab55', 1.4);
  sending.add(cylinder(0.14, 0.11, 0.28, lit, 0, 0.06, 0, 14), sendingShine);
  sending.position.set(0.02, 0, -0.14);
  inHand(sending);
  const spoon = new THREE.Group();
  spoon.add(cylinder(0.012, 0.012, 0.4, oldWood, 0, -0.18, 0, 5), mesh(new THREE.SphereGeometry(0.035, 8, 6), oldWood, 0, -0.39, 0));
  inHand(spoon);
  // What she has split, across both arms: wedges heaped three, two and one.
  /** Across which angle each wedge is split, and how far its middle lies from the heart of the log. */
  const [sweep, radius] = [1.9, 0.085];
  const heart = (2 * radius * Math.sin(sweep / 2)) / (1.5 * sweep);
  const PILE = [
    [-0.095, 0.065, 0.4],
    [0.005, 0.06, 2.3],
    [0.1, 0.07, -0.8],
    [-0.05, 0.135, -2.1],
    [0.055, 0.14, 1.2],
    [0.005, 0.205, -0.4],
  ] as const;
  /** Split wedges, each turned about its own middle and laid in its place in the pile. */
  const wedgesOf = (places: readonly (readonly [number, number, number])[]) => {
    const group = new THREE.Group();
    const wedges = joiner();
    for (const [x, y, turn] of places) {
      const wedge = split(radius, 0.37 + random() * 0.07, sweep);
      const [yaw, aside, tint] = [(random() - 0.5) * 0.24, (random() - 0.5) * 0.04, shade()];
      const laid = (piece: THREE.BufferGeometry) => piece.translate(-heart * Math.cos(sweep / 2), -heart * Math.sin(sweep / 2), 0).rotateZ(turn).rotateY(yaw).translate(x, y, aside);
      wedges.add(bark, laid(wedge.bark), tint);
      for (const face of wedge.pale) wedges.add(sawn, laid(face), tint);
    }
    wedges.build(group);
    return group;
  };
  const armful = wedgesOf(PILE);
  armful.name = 'armful';
  mother.root.add(armful);
  // The same wood by the block until she gathers it, two wedges more at each blow.
  const heap = [0, 2, 4].map((from) => {
    const pair = wedgesOf(PILE.slice(from, from + 2));
    pair.position.set(block - 0.45, homeHeight(block - 0.45, BLOCK_Z + 0.22) - 0.015, BLOCK_Z + 0.22);
    root.add(pair);
    return pair;
  });
  // Boots for the wet sand, and a woven shawl for the cold.
  const leather = standard('#3a2b22', { roughness: 0.6, emissive: '#1a120d', emissiveIntensity: 0.6 });
  const boots = [mother.shins.left, mother.shins.right].map((shin) => {
    const boot = new THREE.Group();
    boot.add(cylinder(0.062, 0.056, 0.24, leather, 0, 0.1, 0, 10), box(0.17, 0.08, 0.11, leather, 0.04, -0.01, 0));
    boot.position.y = -mother.shin;
    shin.add(boot);
    return boot;
  });
  const weave = surface('cloth', '#9c2f6a', { repeat: [6, 3], bump: 1.4, shine: 0.22, roughness: 1, side: THREE.DoubleSide });
  const shawl = mesh(new THREE.LatheGeometry([new THREE.Vector2(0.24, 0.1), new THREE.Vector2(0.22, 0.3), new THREE.Vector2(0.17, 0.46), new THREE.Vector2(0.07, 0.55)], 18, Math.PI * 0.8, Math.PI * 1.4), weave);
  mother.chest.add(shawl);

  const atticShine = glowSprite(halo, palette.warm, 2.6);
  atticShine.position.set(0, FLOOR + 2.62, 0.55);
  house.add(atticShine);

  // Snow on the roof, the awning and the ground.
  const snowfall = new THREE.MeshStandardMaterial({ color: '#c9d6e8', roughness: 0.95, emissive: '#5d7392', emissiveIntensity: 0.3, transparent: true, opacity: 0, depthWrite: false });
  const roofSnow = [-1, 1].map((side) => {
    const layer = box(ROOF.slope, 0.07, 2.2, snowfall, side * (1.05 + 0.13) + side * 0.05, FLOOR + 2.72 + 0.09, -0.45);
    layer.rotation.z = -side * ROOF.pitch;
    house.add(layer);
    return layer;
  });
  const porchSnow = box(4.95, 0.05, 1.28, snowfall, 0, FLOOR + 2.1, 0.67);
  porchSnow.rotation.x = 0.17;
  house.add(porchSnow);
  const drifts = new THREE.PlaneGeometry(22, 6, 110, 30);
  drifts.rotateX(-Math.PI / 2);
  const ground = drifts.attributes.position!;
  for (let i = 0; i < ground.count; i += 1) {
    const x = ground.getX(i) - 10;
    const z = ground.getZ(i) - 2.1;
    // Lying in soft drifts, thin and melted away round the fire.
    const bare = 1 - smooth(0.5, 1.2, Math.hypot(x - PLACES.fire, z));
    const lumps = noise(x * 1.6, z * 2.2, 31) * 0.07 * (1 - bare);
    ground.setXYZ(i, x, homeHeight(x, z) + 0.035 + lumps - bare * 0.08, z);
  }
  drifts.computeVertexNormals();
  const blanketOfSnow = mesh(drifts, snowfall);
  root.add(blanketOfSnow);

  // A board leant up against the wind by the fire.
  const screen = new THREE.Group();
  screen.position.set(PLACES.fire + 0.92, BEACH, 0.2);
  screen.rotation.z = 0.12;
  const windbreak = joiner();
  for (let i = 0; i < 5; i += 1) {
    const tall = 0.76 + random() * 0.08;
    windbreak.add(planking, board(random, [0.055, tall, 0.182], 1, 0.01, 0.007).translate(0, tall / 2, -0.38 + i * 0.19), shade());
  }
  for (const y of [0.18, 0.62]) windbreak.add(piling, board(random, [0.03, 0.06, 0.95]).translate(0.04, y, 0));
  windbreak.add(piling, board(random, [0.4, 0.06, 0.06]).translate(0.2, 0.35, 0));
  windbreak.build(screen);
  root.add(screen);

  // Coffee: an enamel pot hung on three legs over the fire.
  const pot = new THREE.Group();
  pot.name = 'coffee';
  pot.position.set(PLACES.fire, BEACH, 0.08);
  const enamel = standard('#2d5490', { roughness: 0.24, metalness: 0.2, emissive: '#122648', emissiveIntensity: 0.8 });
  const rim = standard('#7d8894', { roughness: 0.3, metalness: 0.3, emissive: '#2a3440', emissiveIntensity: 0.6 });
  const kettle = joiner();
  for (let i = 0; i < 3; i += 1) {
    const leg = new THREE.CylinderGeometry(0.014, 0.014, 0.95, 6).rotateX(Math.sin(i * 2.1) * 0.24).rotateZ(-Math.cos(i * 2.1) * 0.24);
    kettle.add(iron, leg.translate(Math.cos(i * 2.1) * 0.24, 0.45, Math.sin(i * 2.1) * 0.24));
  }
  kettle.add(iron, new THREE.CylinderGeometry(0.006, 0.006, 0.14, 5).translate(0, 0.85, 0));
  kettle.add(iron, new THREE.TorusGeometry(0.1, 0.006, 5, 20, Math.PI).translate(0, 0.685, 0));
  const profile = [
    [0.001, 0.4],
    [0.135, 0.405],
    [0.152, 0.435],
    [0.145, 0.475],
    [0.108, 0.63],
    [0.098, 0.665],
    [0.11, 0.678],
    [0.098, 0.695],
    [0.065, 0.718],
    [0.001, 0.728],
  ] as const;
  kettle.add(enamel, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 22));
  kettle.add(rim, new THREE.TorusGeometry(0.108, 0.007, 6, 24).rotateX(Math.PI / 2).translate(0, 0.678, 0));
  kettle.add(rim, new THREE.SphereGeometry(0.022, 10, 8).translate(0, 0.746, 0));
  const spout = new THREE.CatmullRomCurve3([new THREE.Vector3(0.12, 0.47, 0), new THREE.Vector3(0.19, 0.53, 0), new THREE.Vector3(0.205, 0.62, 0), new THREE.Vector3(0.25, 0.675, 0)]);
  kettle.add(enamel, new THREE.TubeGeometry(spout, 10, 0.021, 8));
  kettle.add(enamel, new THREE.TorusGeometry(0.082, 0.014, 6, 16, Math.PI).rotateZ(Math.PI / 2).translate(-0.122, 0.56, 0));
  kettle.build(pot);
  const steam = [0, 1, 2].map(() => {
    const puff = glowSprite(halo, '#e8dcc8', 0.3);
    pot.add(puff);
    return puff;
  });
  root.add(pot);

  // Beside the fire, on a stool: the cuñapés, still warm, and two cups of it.
  const treats = new THREE.Group();
  treats.name = 'cunapes';
  treats.position.set(PLACES.fire + 0.62, BEACH, 0.43);
  const table = joiner();
  table.add(planking, board(random, [0.44, 0.035, 0.3], 0, 0.01).translate(0, 0.155, 0), 1.2);
  for (const x of [-0.18, 0.18]) for (const z of [-0.11, 0.11]) table.add(piling, board(random, [0.04, 0.15, 0.04]).translate(x, 0.07, z));
  // Held well under white: beside the fire they would otherwise glow like lamps.
  const bread = standard('#9a9a9a', { vertexColors: true, roughness: 0.65, emissive: '#8a5c20', emissiveIntensity: 0.34 });
  for (const [i, [x, y, z]] of (
    [
      [-0.14, 0.205, -0.045],
      [-0.055, 0.205, -0.065],
      [-0.115, 0.205, 0.055],
      [-0.025, 0.205, 0.035],
      [0.005, 0.205, -0.02],
      [-0.085, 0.258, -0.012],
      [-0.04, 0.254, -0.01],
    ] as const
  ).entries()) {
    table.add(bread, cunape(i * 3 + 1).rotateY(i * 2.3).translate(x, y, z));
  }
  const coffee = standard('#2a1408', { roughness: 0.2, emissive: '#1c0c04', emissiveIntensity: 0.6 });
  for (const [x, z] of [
    [0.1, -0.055],
    [0.155, 0.065],
  ] as const) {
    table.add(rim, new THREE.CylinderGeometry(0.036, 0.031, 0.062, 14, 1, true).translate(x, 0.204, z));
    table.add(rim, new THREE.CircleGeometry(0.031, 14).rotateX(-Math.PI / 2).translate(x, 0.175, z));
    table.add(enamel, new THREE.TorusGeometry(0.036, 0.004, 5, 18).rotateX(Math.PI / 2).translate(x, 0.235, z));
    table.add(enamel, new THREE.TorusGeometry(0.018, 0.005, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(x + 0.034, 0.204, z));
    table.add(coffee, new THREE.CircleGeometry(0.033, 14).rotateX(-Math.PI / 2).translate(x, 0.229, z));
  }
  table.build(treats);
  root.add(treats);

  // The shirt the gale takes.
  const loose = shirts[1]!.clone();
  loose.material = (shirts[1]!.material as THREE.MeshStandardMaterial).clone();
  (loose.material as THREE.MeshStandardMaterial).transparent = true;
  root.add(loose);

  // Her line and float, and what she lands.
  const thread = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, () => new THREE.Vector3()));
  const fishingLine = new THREE.Line(thread, new THREE.LineBasicMaterial({ color: '#b9c6d8', transparent: true, opacity: 0.55 }));
  fishingLine.frustumCulled = false;
  const float = mesh(new THREE.SphereGeometry(0.055, 10, 8), standard('#e8a33c', { emissive: '#e8a33c', emissiveIntensity: 0.5 }));
  const landed = fish();
  root.add(fishingLine, float, landed);
  const hanging = new THREE.Vector3();

  const shine = (sprite: THREE.Sprite, opacity: number) => {
    (sprite.material as THREE.SpriteMaterial).opacity = opacity;
    sprite.visible = opacity > 0.01;
  };

  return {
    root,
    mother,
    chimney,
    fire,
    blaze: fireLight,
    set(pose) {
      const time = pose.time;
      sea.value = time % 600;
      root.position.z = pose.home.z;
      mother.set(pose.mother);
      for (const ridge of ridges) ridge.material.color.copy(ridge.night).lerp(ridge.day, pose.dawn);

      shirts.forEach((shirt, index) => {
        const up = pose.home.shirts[index]!;
        shirt.scale.setScalar(Math.max(0.001, up));
        shirt.visible = up > 0.02;
        shirt.rotation.set(Math.sin(time * 1.7 + index * 2.1) * 0.13, Math.sin(time * 0.9 + index) * 0.2, Math.sin(time * 1.3 + index * 1.4) * 0.05);
      });
      lamps.forEach((lamp, index) => {
        const lit = pose.home.porch[index]!;
        lamp.glass.emissiveIntensity = 2.2 * lit;
        shine(lamp.shine, 0.55 * lit * (0.93 + 0.07 * Math.sin(time * 9 + index * 3 + LAMP_TIMES[index]!)));
      });
      porchLight.intensity = 3.2 * pose.home.porch.reduce((sum, lit) => sum + lit, 0);
      const candle = 0.94 + 0.06 * Math.sin(time * 2.3) * Math.sin(time * 5.1);
      windowLight.intensity = 7 * candle;
      // Dim behind closed shutters; the kitchen's, open, lights the porch.
      windowGlow.forEach((sprite, index) => shine(sprite, (0.1 + 0.12 * (index === 1 ? pose.home.hatch : 0)) * candle));

      // The kitchen: the door she goes in by, the oven and what comes out of it.
      door.rotation.y = pose.home.door * 1.5;
      const heat = pose.home.oven;
      kitchen.mouth.emissiveIntensity = 0.5 + 2 * heat;
      kitchen.light.intensity = 1.6 + 2.6 * heat;
      kitchen.saltenas.forEach((one, index) => {
        const made = THREE.MathUtils.clamp(pose.home.saltenas - index, 0, 1);
        one.visible = made > 0.02;
        one.scale.setScalar(Math.max(0.001, made));
      });
      trips.forEach(({ light, shine: sprite }, index) => {
        const lit = THREE.MathUtils.clamp(pose.home.won - index, 0, 1);
        light.visible = lit > 0.02;
        light.scale.setScalar(Math.max(0.001, lit));
        shine(sprite, 0.6 * lit * (0.93 + 0.07 * Math.sin(time * 7 + index * 2)));
      });
      // Taken in, the asado is gone from the fire.
      asado.set(pose.home.asado, pose.home.turn, pose.home.roast, time);
      attic.emissiveIntensity = 1.25 + pose.home.attic * 2.4;
      shine(atticShine, pose.home.attic * 0.5 * (0.94 + 0.06 * Math.sin(time * 3)));
      for (const { hinge, side, kitchen: opens } of shutters) hinge.rotation.y = side * (opens ? pose.home.hatch : 0) * 2.85;
      snowfall.opacity = pose.home.snow * 0.92;
      for (const layer of [...roofSnow, porchSnow, blanketOfSnow]) layer.visible = pose.home.snow > 0.02;
      screen.visible = pose.home.board > 0.02;
      screen.scale.setScalar(Math.max(0.001, pose.home.board));
      for (const served of [pot, treats]) {
        served.visible = pose.home.pot > 0.02;
        served.scale.setScalar(Math.max(0.001, pose.home.pot));
      }
      // From the spout.
      steam.forEach((puff, index) => {
        const part = (time * 0.45 + index / 3) % 1;
        puff.position.set(0.25 + part * 0.08 + Math.sin(time + index * 2) * 0.04, 0.7 + part * 0.55, 0);
        puff.scale.setScalar(0.1 + part * 0.34);
        (puff.material as THREE.SpriteMaterial).opacity = (1 - part) * 0.26 * pose.home.pot;
      });
      const { flyer } = pose.home;
      loose.visible = flyer.alpha > 0.01;
      loose.position.set(flyer.x, flyer.y, 0.9);
      loose.rotation.set(Math.sin(flyer.turn * 1.7) * 0.9, Math.sin(flyer.turn) * 1.1, flyer.turn);
      (loose.material as THREE.MeshStandardMaterial).opacity = flyer.alpha;
      embers.emissiveIntensity = 0.7 + pose.home.fire * 0.9 + Math.sin(time * 6.3) * 0.08;
      const burn = pose.home.fire;
      flames.set(burn, time);
      fireLight.intensity = burn * 12 * (0.86 + 0.14 * Math.sin(time * 11) * Math.sin(time * 4.3));
      shine(fireGlow, 0.32 * burn);

      // What is in her hands grows into them and shrinks away: nothing appears.
      for (const [part, amount] of [
        [axe, pose.props.axe],
        [rod, pose.props.rod],
        [taper, pose.props.taper],
        [brush, pose.props.brush],
        [washing, pose.props.shirt],
        [blanket, pose.props.blanket],
        [basket, pose.props.basket],
        [lamp, pose.props.lamp],
        [shovel, pose.props.shovel],
        [sending, pose.props.lantern],
        [spoon, pose.props.spoon],
        [shawl, pose.props.shawl],
        [boots[0]!, pose.props.boots],
        [boots[1]!, pose.props.boots],
        [armful, pose.props.wood],
      ] as const) {
        part.visible = amount > 0.02;
        part.scale.setScalar(Math.max(0.001, amount));
      }
      heap.forEach((pair, index) => {
        const amount = THREE.MathUtils.clamp(pose.home.heap * heap.length - index, 0, 1);
        pair.visible = amount > 0.02;
        pair.scale.setScalar(Math.max(0.001, amount));
      });
      // Towards her hands, lying on her forearms.
      if (armful.visible) inArms(mother, 0.65, armful.position);
      kitchen.dough.scale.set(1.3 * (1 + 0.12 * pose.props.dough * Math.sin(time * 13)), 0.55 * (1 - 0.14 * pose.props.dough * Math.sin(time * 13)), 1);

      // The log: whole until the axe lands, then in two halves that fall away, then a fresh one.
      const chop = pose.props.axe > 0.5 ? pose.cycle : 0.3;
      const parted = smooth(0.62, 0.72, chop);
      const whole = chop < 0.62 ? smooth(0.02, 0.18, chop) : 0;
      log.visible = whole > 0.02;
      log.scale.setScalar(Math.max(0.001, pose.props.axe > 0.5 ? whole : 1));
      for (const { half, side } of halves) {
        const gone = 1 - smooth(0.84, 0.97, chop);
        half.visible = chop >= 0.62 && gone > 0.02;
        half.position.set(block + side * parted * 0.3, BEACH + 0.67 - smooth(0.66, 0.86, chop) * 0.55, BLOCK_Z);
        half.rotation.z = -side * parted * 1.35;
        half.scale.setScalar(Math.max(0.001, gone));
      }

      // The line runs from the rod's tip to the float.
      const out = pose.props.cast;
      const rodShown = pose.props.rod > 0.4;
      fishingLine.visible = float.visible = rodShown;
      landed.visible = pose.props.fish > 0.02;
      if (rodShown) {
        root.updateMatrixWorld();
        tip.getWorldPosition(hanging);
        root.worldToLocal(hanging);
        const at = new THREE.Vector3(PLACES.jettyEnd + 2.4, waveHeight(PLACES.jettyEnd + 2.4, 0, time, pose.sea), 0.2);
        const rest = new THREE.Vector3(hanging.x + 0.05, hanging.y - 0.7, hanging.z);
        float.position.copy(rest.lerp(at, out));
        float.position.y += Math.sin(Math.PI * out) * 0.9 + Math.sin(time * 3) * 0.015 * out;
        const points = thread.attributes.position!;
        for (let i = 0; i < points.count; i += 1) {
          const part = i / (points.count - 1);
          points.setXYZ(
            i,
            hanging.x + (float.position.x - hanging.x) * part,
            hanging.y + (float.position.y - hanging.y) * part - Math.sin(Math.PI * part) * 0.22 * out,
            hanging.z + (float.position.z - hanging.z) * part,
          );
        }
        points.needsUpdate = true;
        landed.position.copy(float.position).add(new THREE.Vector3(0, -0.14, 0));
        landed.rotation.set(0, 0, -1.3 + Math.sin(time * 17) * 0.35);
        landed.scale.setScalar(0.8 * Math.max(0.001, pose.props.fish));
      }
    },
  };

}
