/**
 * The home shore: a timber house on posts with an attic and a kitchen window, its porch lamps, the jetty with a lantern
 * for every trip won, the washing line, the chopping block, the asado on its iron cross over the fire, and whatever the
 * mother has in her hands. For the weather: snow, a board round the fire, a pot of api and a shirt the wind takes.
 */
import * as THREE from 'three';
import { HOME_ROCKS, homeHeight, restingAt } from '../../../../lib/sea/ground';
import { HOUSE_FLOOR, LAMP_TIMES } from '../../../../lib/sea/mother';
import type { Pose } from '../../../../lib/sea/pose';
import { smooth } from '../../../../lib/sea/math';
import { BEACH, PLACES } from '../../../../lib/sea/world';
import { waveHeight } from '../../../../lib/sea/water';
import { boulder, box, canvasCloth, caustics, cylinder, dice, glowSprite, grain, mesh, noise, paint, planks, rope, shingles, standard, type Palette } from './materials';
import { makePerson, type PersonModel } from './person';

const FLOOR = HOUSE_FLOOR - 0.05;
const Z = -1.9;
/** The kitchen window, in the house's own metres. */
const WINDOW = { from: 0.47, to: 1.77, sill: FLOOR + 0.62, lintel: FLOOR + 1.82 } as const;
const DOOR = { from: -0.51, to: 0.21, top: FLOOR + 1.58 } as const;

function land(palette: Palette, time: { value: number }): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(56, 16.5, 300, 90);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position!;
  const colors = new Float32Array(position.count * 3);
  const sand = new THREE.Color('#8d7658');
  const grass = new THREE.Color('#33402f');
  const random = dice(12);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) - 14;
    const z = position.getZ(i) - 5.75;
    // Towards the glass it eases into the water and falls away to the sea bed.
    const roll = smooth(0.35, 1.4, z);
    const bumps = (random() - 0.5) * 0.03 + Math.sin(x * 0.7 + z * 1.3) * 0.035;
    const jut = roll * (1 - smooth(1.8, 2.5, z)) * (noise(x * 0.6, roll * 3, 2) - 0.5) * 0.18;
    const y = homeHeight(x, z) + bumps * (1 - roll);
    position.setXYZ(i, x, y, z + jut);
    const green = smooth(2.2, 4.5, -z) * smooth(2, 5, -x);
    // The deeper under water, the darker.
    const deep = 1 - smooth(0.02, 2, -y) * 0.9;
    const color = sand.clone().lerp(grass, green).multiplyScalar((0.72 + noise(x * 5, y * 5, z * 5) * 0.56) * deep);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return mesh(geometry, caustics(standard(palette.moon.clone().lerp(new THREE.Color('#ffffff'), 0.7), { vertexColors: true, roughness: 1 }), time));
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

/** A lit window: frame, bars and warm glass. */
function litWindow(wide: number, tall: number, frame: THREE.Material, glass: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  group.add(mesh(new THREE.PlaneGeometry(wide, tall), glass, 0, 0, 0.005));
  for (const [w, h, x, y] of [
    [wide + 0.1, 0.07, 0, tall / 2],
    [wide + 0.14, 0.09, 0, -tall / 2],
    [0.07, tall, -wide / 2, 0],
    [0.07, tall, wide / 2, 0],
    [0.035, tall, 0, 0],
    [wide, 0.035, 0, 0],
  ] as const) {
    group.add(box(w, h, 0.05, frame, x, y, 0.02));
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
  const timber = standard('#ffffff', { map: planks('#7d5a3e', 9, 13, [1, 1]), roughness: 0.85 });
  const boards = planks('#8a6a4c', 8, 15, [1.6, 1]);
  boards.rotation = Math.PI / 2;
  const walls = standard('#ffffff', { map: boards, roughness: 0.9 });
  const darkWood = standard('#4a321f', { roughness: 0.8 });
  const oldWood = standard('#6d5338', { roughness: 0.95 });
  const roofing = standard('#ffffff', { map: shingles('#5c4038', 6), roughness: 0.85 });
  const stone = standard('#77716a', { map: grain('#b9b2a8', 8, 1400), roughness: 0.95 });
  const pine = standard('#1c2b26', { roughness: 1 });
  const trunk = standard('#2e221a', { roughness: 1 });
  const rosy = standard('#f2e7d0', { emissive: '#ffb257', emissiveIntensity: 1.25, roughness: 0.6 });
  const attic = rosy.clone();

  const sea = { value: 0 };
  root.add(land(palette, sea));
  const shingle = caustics(standard('#6b6459', { map: grain('#c4c2bc', 25, 1600, [2, 2]), roughness: 1, vertexColors: true }), sea);
  for (const rock of HOME_ROCKS) {
    const lump = boulder(rock.radius, Math.floor(random() * 900), shingle, new THREE.Vector3(rock.x, restingAt(rock, homeHeight), rock.z));
    lump.rotation.y = random() * 6;
    root.add(lump);
  }

  // The jetty: boards on posts that go down into the water.
  for (let x = -0.4; x < 3.2; x += 0.3) root.add(box(0.27, 0.07, 1.25, oldWood, x, 0.45 + (random() - 0.5) * 0.012, 0));
  for (const x of [0.3, 1.8, 3.05]) {
    for (const z of [-0.55, 0.55]) root.add(cylinder(0.075, 0.09, 3, darkWood, x, -1.02, z, 8));
    root.add(cylinder(0.08, 0.08, 0.2, darkWood, x, 0.58, -0.55, 8));
  }
  root.add(rope([[0.3, 0.66, -0.55], [1.05, 0.5, -0.55], [1.8, 0.66, -0.55], [2.4, 0.52, -0.55], [3.05, 0.66, -0.55]], 0.018, standard('#a68d60')));

  // The house on its posts.
  const house = new THREE.Group();
  house.position.set(PLACES.house, 0, Z);
  root.add(house);
  for (const x of [-2.2, -0.75, 0.75, 2.2]) {
    for (const z of [-0.95, 0.95]) house.add(cylinder(0.085, 0.1, FLOOR - BEACH + 0.15, darkWood, x, (FLOOR + BEACH) / 2 - 0.08, z, 8));
  }
  house.add(box(4.8, 0.14, 2.5, timber, 0, FLOOR - 0.02, 0));
  // Walls, set back so there is a porch in front: the front one with a door and the kitchen window cut through it.
  const bottom = FLOOR + 0.045;
  const top = FLOOR + 2.095;
  /** A piece of the front wall, its boards running on from piece to piece. */
  const panel = (x0: number, x1: number, y0: number, y1: number) => {
    const piece = box(x1 - x0, y1 - y0, 0.1, walls, (x0 + x1) / 2, (y0 + y1) / 2, 0.15);
    const uv = piece.geometry.attributes.uv!;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, (x0 + 2.05 + uv.getX(i) * (x1 - x0)) / 4.1, (y0 - bottom + uv.getY(i) * (y1 - y0)) / 2.05);
    house.add(piece);
  };
  panel(-2.05, DOOR.from, bottom, top);
  panel(DOOR.from, DOOR.to, DOOR.top, top);
  panel(DOOR.to, WINDOW.from, bottom, top);
  panel(WINDOW.from, WINDOW.to, bottom, WINDOW.sill);
  panel(WINDOW.from, WINDOW.to, WINDOW.lintel, top);
  panel(WINDOW.to, 2.05, bottom, top);
  for (const x of [-2.0, 2.0]) house.add(box(0.1, 2.05, 1.4, walls, x, FLOOR + 1.07, -0.6));
  house.add(box(4.1, 2.05, 0.1, walls, 0, FLOOR + 1.07, -1.25));
  for (const x of [-2.06, 2.06]) house.add(box(0.13, 2.1, 0.13, darkWood, x, FLOOR + 1.08, 0.2));
  // The door, on its hinge.
  const door = new THREE.Group();
  door.position.set(DOOR.from, 0, 0.16);
  const leaf = standard('#76503a', { map: planks('#76503a', 5, 17) });
  door.add(box(DOOR.to - DOOR.from, DOOR.top - bottom, 0.05, leaf, (DOOR.to - DOOR.from) / 2, (DOOR.top + bottom) / 2, 0));
  door.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), standard('#c69a4e', { metalness: 0.7, roughness: 0.3 }), DOOR.to - DOOR.from - 0.12, FLOOR + 0.78, 0.05));
  house.add(door);
  for (const x of [DOOR.from - 0.04, DOOR.to + 0.04]) house.add(box(0.08, DOOR.top - bottom, 0.08, darkWood, x, (DOOR.top + bottom) / 2, 0.2));
  house.add(box(DOOR.to - DOOR.from + 0.16, 0.09, 0.09, darkWood, (DOOR.from + DOOR.to) / 2, DOOR.top + 0.02, 0.2));
  const left = litWindow(0.72, 0.78, darkWood, rosy);
  left.position.set(-1.28, FLOOR + 1.12, 0.21);
  house.add(left);

  // The kitchen behind the wide window: a warm wall, the table where she folds the salteñas on a striped cloth, and the
  // little clay oven.
  const plaster = standard('#a8754c', { emissive: '#a8643a', emissiveIntensity: 0.42, roughness: 1 });
  house.add(mesh(new THREE.PlaneGeometry(1.9, 2), plaster, 1.1, FLOOR + 1.05, -0.78));
  house.add(mesh(new THREE.PlaneGeometry(0.62, 1.6), standard('#3b2618', { emissive: '#5a3018', emissiveIntensity: 0.5 }), -0.15, FLOOR + 0.82, -0.7));
  const shelfWood = standard('#6b4426', { roughness: 0.7, emissive: '#3a2210', emissiveIntensity: 0.4 });
  house.add(box(1.5, 0.05, 0.16, shelfWood, 1.05, FLOOR + 1.58, -0.68));
  for (const [x, color] of [[0.55, '#7d8a6a'], [0.78, '#b5653c'], [1.0, '#c9b27a'], [1.22, '#8a4f37']] as const) {
    house.add(cylinder(0.07, 0.06, 0.15, standard(color, { emissive: color, emissiveIntensity: 0.25 }), x, FLOOR + 1.68, -0.68, 12));
  }
  const tableTop = FLOOR + 0.8;
  house.add(box(1.2, 0.05, 0.34, shelfWood, 1.1, tableTop, -0.04));
  for (const x of [0.55, 1.65]) house.add(box(0.05, tableTop - bottom, 0.05, shelfWood, x, (tableTop + bottom) / 2, -0.04));
  const aguayo = paint(256, 128, (context) => {
    // Bands of bright wool, with fine lines between, as they weave it in the Andes.
    const bands = ['#c2303a', '#e8792b', '#d94f86', '#2f9d8f', '#3f7a3a', '#6d3f97', '#e0a52c', '#c2303a'];
    bands.forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(0, index * 16, 256, 16);
      context.fillStyle = index % 2 ? '#f2ead8' : '#1d1a22';
      context.fillRect(0, index * 16, 256, 2);
      if (index % 3 === 1) for (let x = 4; x < 256; x += 12) context.fillRect(x, index * 16 + 7, 5, 4);
    });
  });
  const cloth = standard('#ffffff', { map: aguayo, emissive: '#ffffff', emissiveMap: aguayo, emissiveIntensity: 0.22, side: THREE.DoubleSide, roughness: 1 });
  const laid = mesh(new THREE.PlaneGeometry(1.26, 0.36), cloth, 1.1, tableTop + 0.028, -0.04);
  laid.rotation.x = -Math.PI / 2;
  house.add(laid, mesh(new THREE.PlaneGeometry(1.26, 0.24), cloth, 1.1, tableTop - 0.09, 0.135));
  const dough = mesh(new THREE.SphereGeometry(0.11, 14, 10), standard('#e3d2ae', { emissive: '#e3d2ae', emissiveIntensity: 0.18 }), 1.12, tableTop + 0.075, -0.1);
  dough.scale.set(1.3, 0.55, 1);
  house.add(dough);
  // Each salteña: a plump half moon with its braided edge along the top.
  const crust = standard('#d8933c', { emissive: '#c07722', emissiveIntensity: 0.3, roughness: 0.6 });
  const braid = standard('#a9611f', { emissive: '#8a4a14', emissiveIntensity: 0.35, roughness: 0.6 });
  const saltenas = [0.62, 0.79, 1.42, 1.56, 0.96].map((x) => {
    const one = new THREE.Group();
    const belly = mesh(new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), crust);
    belly.scale.set(1.05, 0.95, 0.62);
    const edge = mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 16, Math.PI), braid, 0, 0.005, 0);
    one.add(belly, edge);
    for (let k = 1; k < 6; k += 1) {
      const angle = (k / 6) * Math.PI;
      one.add(mesh(new THREE.SphereGeometry(0.018, 6, 6), braid, Math.cos(angle) * 0.072, Math.sin(angle) * 0.072 + 0.005, 0));
    }
    one.position.set(x, tableTop + 0.035, 0.06);
    house.add(one);
    return one;
  });
  const oven = new THREE.Group();
  oven.position.set(1.62, FLOOR + 0.86, -0.56);
  const clay = standard('#9a5b3d', { emissive: '#4a2413', emissiveIntensity: 0.4, roughness: 1 });
  const mouth = standard('#ffb257', { emissive: '#ff8a2a', emissiveIntensity: 1.6 });
  oven.add(mesh(new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), clay));
  const glow = mesh(new THREE.CircleGeometry(0.085, 16, 0, Math.PI), mouth, 0, 0.012, 0.19);
  oven.add(glow, box(0.44, 0.06, 0.4, clay, 0, -0.03, 0));
  house.add(oven);
  const kitchenLight = new THREE.PointLight('#ffb968', 0, 4.5, 1.5);
  kitchenLight.position.set(1.1, FLOOR + 1.75, -0.1);
  house.add(kitchenLight);
  // The open window's frame.
  for (const [w, h, x, y] of [
    [WINDOW.to - WINDOW.from + 0.14, 0.08, (WINDOW.from + WINDOW.to) / 2, WINDOW.lintel + 0.02],
    [WINDOW.to - WINDOW.from + 0.18, 0.1, (WINDOW.from + WINDOW.to) / 2, WINDOW.sill - 0.02],
    [0.08, WINDOW.lintel - WINDOW.sill, WINDOW.from - 0.02, (WINDOW.sill + WINDOW.lintel) / 2],
    [0.08, WINDOW.lintel - WINDOW.sill, WINDOW.to + 0.02, (WINDOW.sill + WINDOW.lintel) / 2],
  ] as const) {
    house.add(box(w, h, 0.08, darkWood, x, y, 0.22));
  }
  // Gable, roof and the attic window.
  const gable = new THREE.Shape();
  gable.moveTo(-2.1, 0);
  gable.lineTo(0, 1.32);
  gable.lineTo(2.1, 0);
  gable.lineTo(-2.1, 0);
  const end = mesh(new THREE.ExtrudeGeometry(gable, { depth: 1.5, bevelEnabled: false }), walls, 0, FLOOR + 2.09, -1.3);
  house.add(end);
  const pitch = Math.atan2(1.32, 2.1);
  const slope = Math.hypot(2.1, 1.32) + 0.34;
  for (const side of [-1, 1]) {
    const roof = box(slope, 0.11, 2.15, roofing, side * (1.05 + 0.13), FLOOR + 2.09 + 0.63, -0.45);
    roof.rotation.z = -side * pitch;
    house.add(roof);
  }
  house.add(cylinder(0.06, 0.06, 2.2, darkWood, 0, FLOOR + 3.47, -0.45, 6).rotateX(Math.PI / 2));
  const atticWindow = litWindow(0.46, 0.46, darkWood, attic);
  atticWindow.position.set(0, FLOOR + 2.62, 0.22);
  house.add(atticWindow);
  // Chimney.
  house.add(box(0.36, 0.95, 0.36, stone, 1.15, FLOOR + 3.02, -0.8), box(0.46, 0.09, 0.46, darkWood, 1.15, FLOOR + 3.52, -0.8));
  const chimney = new THREE.Vector3(PLACES.house + 1.15, FLOOR + 3.62, Z - 0.8);

  // Porch: an awning, its posts, a rail and the steps down.
  const awning = box(4.9, 0.09, 1.25, roofing, 0, FLOOR + 2.02, 0.68);
  awning.rotation.x = 0.17;
  house.add(awning);
  for (const x of [-2.32, 2.32]) house.add(cylinder(0.055, 0.055, 1.94, darkWood, x, FLOOR + 0.98, 1.14, 8));
  for (let x = -2.3; x <= 2.31; x += 0.29) {
    if (x > -0.62 && x < 0.34) continue;
    house.add(box(0.05, 0.56, 0.05, oldWood, x, FLOOR + 0.33, 1.17));
  }
  for (const [x, wide] of [
    [-1.48, 1.7],
    [1.33, 1.95],
  ] as const) {
    house.add(box(wide, 0.08, 0.1, oldWood, x, FLOOR + 0.64, 1.17));
  }
  for (let step = 0; step < 3; step += 1) house.add(box(0.9, 0.07, 0.3, oldWood, -0.15, FLOOR - 0.2 - step * 0.2, 1.38 + step * 0.24));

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
  const [from, to] = [PLACES.line - 0.95, PLACES.line + 1.35];
  for (const x of [from, to]) root.add(cylinder(0.045, 0.06, 1.7, oldWood, x, BEACH + 0.85, -0.45, 7));
  root.add(rope([[from, BEACH + 1.66, -0.45], [(from + to) / 2, BEACH + 1.56, -0.45], [to, BEACH + 1.66, -0.45]], 0.01, standard('#cbbd96', { emissive: '#cbbd96', emissiveIntensity: 0.15 })));
  const linen = canvasCloth(9);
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
    const geometry = new THREE.ShapeGeometry(shape);
    const material = standard(color as string, { map: linen, side: THREE.DoubleSide, emissive: color as string, emissiveIntensity: 0.14 });
    const shirt = mesh(geometry, material, PLACES.line + (offset as number) + 0.2, BEACH + 1.59, -0.43);
    root.add(shirt);
    return shirt;
  });
  const basket = new THREE.Group();
  basket.position.set(PLACES.line + 0.05, BEACH, 0.15);
  const wicker = standard('#a5824f', { map: grain('#d8c49a', 14, 900, [3, 1]) });
  basket.add(cylinder(0.27, 0.2, 0.26, wicker, 0, 0.13, 0, 14), mesh(new THREE.TorusGeometry(0.27, 0.025, 6, 20).rotateX(Math.PI / 2), wicker, 0, 0.26, 0));
  basket.add(mesh(new THREE.SphereGeometry(0.19, 10, 8), standard('#cfd8e2', { map: linen }), 0, 0.22, 0));
  root.add(basket);

  // The chopping block, the woodpile and the log under the axe.
  const block = PLACES.chopping;
  const bark = standard('#4a3524', { map: grain('#a88a66', 17, 1600), roughness: 1 });
  const cut = standard('#b9915f', { map: grain('#e0c49a', 19, 700) });
  root.add(cylinder(0.27, 0.3, 0.5, bark, block, BEACH + 0.25, 0, 14), cylinder(0.265, 0.265, 0.02, cut, block, BEACH + 0.51, 0, 14));
  for (const [x, y] of [
    [0, 0.09],
    [0.19, 0.09],
    [0.38, 0.09],
    [0.095, 0.25],
    [0.285, 0.25],
    [0.19, 0.41],
  ] as const) {
    root.add(cylinder(0.092, 0.092, 0.6, bark, block - 1.35 + x, BEACH + y, -0.75, 9).rotateX(Math.PI / 2));
  }
  const log = cylinder(0.11, 0.12, 0.3, bark, block, BEACH + 0.67, 0, 9);
  const halves = [-1, 1].map((side) => {
    const half = mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.3, 9, 1, false, side < 0 ? Math.PI : 0, Math.PI), cut, block, BEACH + 0.67, 0);
    root.add(half);
    return { half, side };
  });
  root.add(log);

  // The fire: stones, logs and embers, and beside them the ribs on an iron cross leaning over the heat.
  const hearth = new THREE.Group();
  hearth.position.set(PLACES.fire, BEACH, 0.05);
  for (let i = 0; i < 11; i += 1) {
    const angle = (i / 11) * Math.PI * 2;
    const rock = mesh(new THREE.DodecahedronGeometry(0.1 + random() * 0.04, 0), stone, Math.cos(angle) * 0.46, 0.05, Math.sin(angle) * 0.34);
    rock.rotation.set(random() * 3, random() * 3, random() * 3);
    hearth.add(rock);
  }
  for (const turn of [0.4, -0.5, 1.5]) {
    const stick = cylinder(0.045, 0.05, 0.56, standard('#32211a', { emissive: '#7a2a08', emissiveIntensity: 0.4 }), 0, 0.09, 0, 7);
    stick.rotation.set(Math.PI / 2 - 0.2, turn, 0);
    hearth.add(stick);
  }
  const emberMap = grain('#b0481a', 43, 900, [2, 2]);
  const embers = standard('#ff7a2a', { map: emberMap, emissive: '#ff5a10', emissiveMap: emberMap, emissiveIntensity: 1.3 });
  const bed = mesh(new THREE.CircleGeometry(0.34, 20), embers, 0, 0.035, 0);
  bed.rotation.x = -Math.PI / 2;
  hearth.add(bed);
  const flames = [0, 1, 2, 3].map((i) => {
    const flame = glowSprite(halo, i < 2 ? '#ff8a2a' : '#ffd27a', 0.42);
    hearth.add(flame);
    return flame;
  });
  const iron = standard('#2a2d31', { metalness: 0.75, roughness: 0.45 });
  // Driven into the sand beside the fire and leaning in over it; she turns it about its own stake.
  const stake = new THREE.Group();
  stake.position.set(0.5, -0.05, -0.04);
  stake.rotation.z = 0.34;
  const cross = new THREE.Group();
  stake.add(cross);
  cross.add(cylinder(0.022, 0.028, 1.35, iron, 0, 0.66, 0, 8));
  cross.add(box(0.035, 0.035, 0.6, iron, 0, 1.12, 0), box(0.035, 0.035, 0.6, iron, 0, 0.55, 0));
  const meat = standard('#8c3b25', { map: grain('#c98a6a', 45, 1300), emissive: '#5a1c0c', emissiveIntensity: 0.35, roughness: 0.55 });
  const fat = standard('#e2b98a', { emissive: '#8a5a30', emissiveIntensity: 0.3, roughness: 0.5 });
  const bone = standard('#efe3c8', { emissive: '#8f8468', emissiveIntensity: 0.3 });
  cross.add(box(0.06, 0.52, 0.56, meat, -0.035, 0.84, 0), box(0.064, 0.05, 0.57, fat, -0.035, 1.09, 0));
  for (let i = 0; i < 6; i += 1) {
    const z = -0.23 + i * 0.092;
    cross.add(box(0.016, 0.56, 0.026, bone, -0.072, 0.84, z));
    cross.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), bone, -0.072, 1.125, z));
  }
  hearth.add(stake);
  // Brine in a bottle, for basting.
  const brine = standard('#9fc7b4', { transparent: true, opacity: 0.75, roughness: 0.15, emissive: '#2f5548', emissiveIntensity: 0.5 });
  hearth.add(cylinder(0.055, 0.06, 0.2, brine, -0.62, 0.1, 0.22, 10), cylinder(0.022, 0.035, 0.07, brine, -0.62, 0.23, 0.22, 8), cylinder(0.022, 0.022, 0.035, oldWood, -0.62, 0.285, 0.22, 8));
  const fireLight = new THREE.PointLight('#ff8c3a', 8, 9, 1.5);
  fireLight.position.set(0, 0.55, 0.45);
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
  const washing = box(0.3, 0.26, 0.05, standard('#cdd9e6', { map: linen, emissive: '#cdd9e6', emissiveIntensity: 0.1 }), 0.02, -0.14, 0);
  inHand(washing);
  const blanket = new THREE.Group();
  const wool = standard('#9a6a45', { map: canvasCloth(15), emissive: '#9a6a45', emissiveIntensity: 0.16 });
  blanket.add(box(0.5, 0.2, 0.34, wool, 0.1, 0.05, -0.15), box(0.46, 0.07, 0.3, standard('#c9b79a', { emissive: '#c9b79a', emissiveIntensity: 0.14 }), 0.1, 0.19, -0.15));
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
  // Boots for the wet sand, and a woven shawl for the cold.
  const leather = standard('#3a2b22', { roughness: 0.6, emissive: '#1a120d', emissiveIntensity: 0.6 });
  const boots = [mother.shins.left, mother.shins.right].map((shin) => {
    const boot = new THREE.Group();
    boot.add(cylinder(0.062, 0.056, 0.24, leather, 0, 0.1, 0, 10), box(0.17, 0.08, 0.11, leather, 0.04, -0.01, 0));
    boot.position.y = -mother.shin;
    shin.add(boot);
    return boot;
  });
  const weave = standard('#9c2f6a', { map: canvasCloth(21), roughness: 1, side: THREE.DoubleSide, emissive: '#9c2f6a', emissiveIntensity: 0.22 });
  const shawl = mesh(new THREE.LatheGeometry([new THREE.Vector2(0.24, 0.1), new THREE.Vector2(0.22, 0.3), new THREE.Vector2(0.17, 0.46), new THREE.Vector2(0.07, 0.55)], 18, Math.PI * 0.8, Math.PI * 1.4), weave);
  mother.chest.add(shawl);

  // Shutters on every window, closed, with light between their slats. She opens the kitchen's from inside while she
  // bakes there.
  const paintwork = standard('#3f6b63', { map: planks('#8fb3a8', 6, 23), roughness: 0.8, side: THREE.DoubleSide });
  const shutters = (
    [
      [-1.28, FLOOR + 1.12, 0.72, 0.78, false],
      [(WINDOW.from + WINDOW.to) / 2, (WINDOW.sill + WINDOW.lintel) / 2, WINDOW.to - WINDOW.from, WINDOW.lintel - WINDOW.sill, true],
      [0, FLOOR + 2.62, 0.46, 0.46, false],
    ] as const
  ).flatMap(([x, y, wide, tall, kitchen]) =>
    [-1, 1].map((side) => {
      const hinge = new THREE.Group();
      hinge.position.set(x + (side * wide) / 2, y, 0.27);
      const leaf = wide / 2;
      const middle = (-side * leaf) / 2;
      // Two stiles and two rails, and the slats between them.
      for (const at of [-1, 1]) {
        hinge.add(box(0.035, tall, 0.035, paintwork, middle + at * (leaf / 2 - 0.018), 0, 0));
        hinge.add(box(leaf, 0.045, 0.035, paintwork, middle, at * (tall / 2 - 0.022), 0));
      }
      const slats = Math.round((tall - 0.1) / 0.085);
      for (let k = 0; k < slats; k += 1) {
        const slat = box(leaf - 0.07, 0.052, 0.016, paintwork, middle, -tall / 2 + 0.07 + k * ((tall - 0.14) / Math.max(1, slats - 1)), 0);
        slat.rotation.x = -0.35;
        hinge.add(slat);
      }
      house.add(hinge);
      return { hinge, side, kitchen };
    }),
  );
  const atticShine = glowSprite(halo, palette.warm, 2.6);
  atticShine.position.set(0, FLOOR + 2.62, 0.55);
  house.add(atticShine);

  // Snow on the roof, the awning and the ground.
  const snowfall = new THREE.MeshStandardMaterial({ color: '#c9d6e8', roughness: 0.95, emissive: '#5d7392', emissiveIntensity: 0.3, transparent: true, opacity: 0, depthWrite: false });
  const roofSnow = [-1, 1].map((side) => {
    const layer = box(slope, 0.07, 2.2, snowfall, side * (1.05 + 0.13) + side * 0.05, FLOOR + 2.72 + 0.09, -0.45);
    layer.rotation.z = -side * pitch;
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

  // A board leant up against the wind by the fire, and the pot of api on three legs over it.
  const screen = new THREE.Group();
  screen.position.set(PLACES.fire + 0.92, BEACH, 0.2);
  screen.add(box(0.07, 0.8, 0.95, oldWood, 0, 0.4, 0), box(0.4, 0.06, 0.06, darkWood, 0.2, 0.35, 0));
  screen.rotation.z = 0.12;
  root.add(screen);
  const pot = new THREE.Group();
  pot.position.set(PLACES.fire, BEACH, 0.08);
  const clay2 = standard('#7a4a35', { roughness: 0.8, emissive: '#2a1208', emissiveIntensity: 0.5 });
  const belly = mesh(new THREE.SphereGeometry(0.21, 18, 12, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.8), clay2, 0, 0.55, 0);
  const api = mesh(new THREE.CircleGeometry(0.15, 18), standard('#6a2b86', { emissive: '#6a2b86', emissiveIntensity: 0.8 }), 0, 0.69, 0);
  api.rotation.x = -Math.PI / 2;
  pot.add(belly, api);
  for (let i = 0; i < 3; i += 1) {
    const leg = cylinder(0.014, 0.014, 0.95, iron, Math.cos(i * 2.1) * 0.24, 0.45, Math.sin(i * 2.1) * 0.24, 5);
    leg.rotation.set(Math.sin(i * 2.1) * 0.24, 0, -Math.cos(i * 2.1) * 0.24);
    pot.add(leg);
  }
  const steam = [0, 1, 2].map(() => {
    const puff = glowSprite(halo, '#c9a6ff', 0.3);
    pot.add(puff);
    return puff;
  });
  root.add(pot);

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
      mouth.emissiveIntensity = 0.5 + 2 * heat;
      kitchenLight.intensity = 1.6 + 2.6 * heat;
      saltenas.forEach((one, index) => {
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
      cross.rotation.y = pose.home.turn;
      // Taken in, the asado is gone from the fire.
      stake.visible = pose.home.asado > 0.02;
      stake.scale.setScalar(Math.max(0.001, pose.home.asado));
      attic.emissiveIntensity = 1.25 + pose.home.attic * 2.4;
      shine(atticShine, pose.home.attic * 0.5 * (0.94 + 0.06 * Math.sin(time * 3)));
      for (const { hinge, side, kitchen } of shutters) hinge.rotation.y = side * (kitchen ? pose.home.hatch : 0) * 2.85;
      snowfall.opacity = pose.home.snow * 0.92;
      for (const layer of [...roofSnow, porchSnow, blanketOfSnow]) layer.visible = pose.home.snow > 0.02;
      screen.visible = pose.home.board > 0.02;
      screen.scale.setScalar(Math.max(0.001, pose.home.board));
      pot.visible = pose.home.pot > 0.02;
      pot.scale.setScalar(Math.max(0.001, pose.home.pot));
      steam.forEach((puff, index) => {
        const part = (time * 0.45 + index / 3) % 1;
        puff.position.set(Math.sin(time + index * 2) * 0.06, 0.74 + part * 0.6, 0);
        puff.scale.setScalar(0.18 + part * 0.35);
        (puff.material as THREE.SpriteMaterial).opacity = (1 - part) * 0.3 * pose.home.pot;
      });
      const { flyer } = pose.home;
      loose.visible = flyer.alpha > 0.01;
      loose.position.set(flyer.x, flyer.y, 0.9);
      loose.rotation.set(Math.sin(flyer.turn * 1.7) * 0.9, Math.sin(flyer.turn) * 1.1, flyer.turn);
      (loose.material as THREE.MeshStandardMaterial).opacity = flyer.alpha;
      embers.emissiveIntensity = 0.7 + pose.home.fire * 0.9 + Math.sin(time * 6.3) * 0.08;
      const burn = pose.home.fire;
      flames.forEach((flame, index) => {
        const beat = time * (7 + index * 1.7) + index * 2;
        const tall = burn * (0.34 + 0.12 * Math.sin(beat) + 0.07 * Math.sin(beat * 2.3));
        flame.position.set(Math.sin(beat * 0.6) * 0.07 + (index - 1.5) * 0.06, 0.16 + tall * 0.45, 0.03 * index);
        flame.scale.set(tall * 0.75, tall * 1.5, 1);
      });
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
      ] as const) {
        part.visible = amount > 0.02;
        part.scale.setScalar(Math.max(0.001, amount));
      }
      dough.scale.set(1.3 * (1 + 0.12 * pose.props.dough * Math.sin(time * 13)), 0.55 * (1 - 0.14 * pose.props.dough * Math.sin(time * 13)), 1);

      // The log: whole until the axe lands, then in two halves that fall away, then a fresh one.
      const chop = pose.props.axe > 0.5 ? pose.cycle : 0.3;
      const split = smooth(0.62, 0.72, chop);
      const whole = chop < 0.62 ? smooth(0.02, 0.18, chop) : 0;
      log.visible = whole > 0.02;
      log.scale.setScalar(Math.max(0.001, pose.props.axe > 0.5 ? whole : 1));
      for (const { half, side } of halves) {
        const gone = 1 - smooth(0.84, 0.97, chop);
        half.visible = chop >= 0.62 && gone > 0.02;
        half.position.set(block + side * split * 0.3, BEACH + 0.67 - smooth(0.66, 0.86, chop) * 0.55, 0);
        half.rotation.z = -side * split * 1.35;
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
