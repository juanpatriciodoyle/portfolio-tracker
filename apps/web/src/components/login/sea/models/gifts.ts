/**
 * What home grows by: patujú flowers by the steps, a hammock on the porch, fileteado along the boat, a string of lights,
 * a swing for the girls, a toborochi, a clay oven, a macaw on the rail, a telescope on the jetty, and at last the
 * toborochi grown and in full flower. All that stands ashore keeps behind where she walks and they sit.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { amountOf, CLAY_OVEN, inTurn, toborochiAt } from '../../../../lib/sea/gifts';
import { homeHeight } from '../../../../lib/sea/ground';
import { skin } from '../../../../lib/sea/hull';
import { smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { DECK, PLACES } from '../../../../lib/sea/world';
import { makeFire } from './fire';
import { selfLit } from './friends';
import { FLOOR, Z } from './house';
import { dice, glowSprite, mesh, paint, solid, standard, type Palette } from './materials';
import { surface, tiled } from './surfaces';

export interface GiftsModel {
  /** What stands at home: the stage hangs it from the house's own shore, so that it goes where that goes. */
  ashore: THREE.Group;
  /** What is painted or hung on the boat, in the boat's own metres. */
  aboard: THREE.Group;
  set(pose: Pose): void;
}

/** A place on the house, from its middle and its floor. */
const onHouse = (x: number, y: number, z: number) => new THREE.Vector3(PLACES.house + x, FLOOR + y, Z + z);
/** A place on the ground at home. */
const onGround = (x: number, z: number) => new THREE.Vector3(x, homeHeight(x, z), z);

const at = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const UP = at(0, 1);

/** A round bar from one point to another, `from` thick at its start and `to` at its end. */
function strut(a: THREE.Vector3, b: THREE.Vector3, from: number, to = from, sides = 7): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(to, from, along.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()));
  return geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

const cord = (points: THREE.Vector3[], radius: number, parts = 12): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), parts, radius, 5);

/** Many shapes of one material, drawn at once. */
function merged(geometries: THREE.BufferGeometry[], material: THREE.Material): THREE.Mesh {
  return mesh(mergeGeometries(geometries.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry)))!, material);
}

/** A shape with its colour in its corners, so that shapes of many colours can share a material. */
function coloured(geometry: THREE.BufferGeometry, colour: THREE.ColorRepresentation | ((point: THREE.Vector3) => THREE.Color)): THREE.BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  out.deleteAttribute('uv');
  const position = out.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  const flat = new THREE.Color();
  const pick = typeof colour === 'function' ? colour : () => flat.set(colour);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) pick(point.fromBufferAttribute(position, i)).toArray(colours, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return out;
}

/** Flat pieces laid one by one, each of one colour: leaves, petals, woven cloth. */
function flats() {
  const points: number[] = [];
  const colours: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, colour: THREE.Color) => {
    for (const corner of [a, b, c]) {
      points.push(corner.x, corner.y, corner.z);
      colours.push(colour.r, colour.g, colour.b);
    }
  };
  return {
    tri,
    quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, colour: THREE.Color) {
      tri(a, b, c, colour);
      tri(a, c, d, colour);
    },
    build(): THREE.BufferGeometry {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

/** Grows from the foot it stands on; at nothing it is not there at all. */
function grow(part: THREE.Object3D, amount: number): void {
  part.visible = amount > 0.001;
  part.scale.setScalar(Math.max(0.001, amount));
}

function named(name: string, foot: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.position.copy(foot);
  return group;
}

/** The materials of what stands ashore: never shared with the boat, since the shore's are cut at the waterline. */
function materials() {
  const painted = standard('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  return {
    /** Leaves, flowers and feathers, with a little light of their own so that their colours show at night. */
    painted: selfLit(painted, 0.3),
    woven: selfLit(surface('cloth', '#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), 0.16),
    wood: surface('wood', '#7a5434', { shine: 0.14 }),
    bark: surface('wood', '#77754f', { shine: 0.16, roughness: 0.95 }),
    brick: surface('brick', '#9a5840', { shine: 0.12 }),
    adobe: surface('plaster', '#b0714a', { shine: 0.18, roughness: 0.95 }),
    cordage: standard('#cbb786', { roughness: 0.95, emissive: '#cbb786', emissiveIntensity: 0.14 }),
    brass: standard('#c59545', { roughness: 0.32, metalness: 0.75, emissive: '#5c3d0e', emissiveIntensity: 0.55 }),
  };
}
type Materials = ReturnType<typeof materials>;

const shade = (hex: string) => new THREE.Color(hex);

// Patujú, by the steps.

/** A broad paddle of a leaf along a bent spine, its midrib pale. */
function blade(into: ReturnType<typeof flats>, spine: THREE.Curve<THREE.Vector3>, wide: number, dark: THREE.Color, light: THREE.Color): void {
  const parts = 9;
  const rows = Array.from({ length: parts + 1 }, (_, i) => {
    const part = i / parts;
    const middle = spine.getPoint(part);
    const along = spine.getTangent(part);
    // Across in the plane we look at, so that the leaf shows us its whole breadth.
    const across = at(-along.y, along.x).normalize().multiplyScalar(wide * Math.sin(Math.PI * Math.min(0.97, part * 0.9 + 0.05)) ** 0.8);
    return [middle.clone().sub(across).setZ(middle.z - 0.025), middle.clone().setZ(middle.z + 0.012), middle.clone().add(across).setZ(middle.z - 0.025)] as const;
  });
  for (let i = 0; i < parts; i += 1) {
    const [a, b] = [rows[i]!, rows[i + 1]!];
    into.quad(a[0], b[0], b[1], a[1], dark);
    into.quad(a[1], b[1], b[2], a[2], light);
  }
}

/** A hanging spike of Heliconia rostrata: red boats with yellow tips and a green edge, one side and then the other. */
function spike(from: THREE.Vector3, side: 1 | -1, long: number): THREE.BufferGeometry[] {
  const stalk = new THREE.CatmullRomCurve3([from, from.clone().add(at(side * 0.09, 0.09, 0.05)), from.clone().add(at(side * 0.17, 0.02, 0.08)), from.clone().add(at(side * 0.19, -long, 0.09))]);
  const red = shade('#e0262c');
  const yellow = shade('#ffc62a');
  const green = shade('#5c9c38');
  const bracts = Array.from({ length: 6 }, (_, i) => {
    const size = 0.21 * (1 - i * 0.075);
    const hand = i % 2 === 0 ? 1 : -1;
    const geometry = new THREE.ConeGeometry(size * 0.29, size, 6, 5).translate(0, size / 2, 0);
    geometry.scale(1, 1, 0.55);
    const painted = coloured(geometry, (point) => (point.y > size * 0.82 ? green : point.y > size * 0.52 ? yellow : red));
    painted.rotateZ(-hand * 1.08);
    const where = stalk.getPoint(0.36 + (i / 5) * 0.62);
    return painted.translate(where.x, where.y, where.z);
  });
  return [coloured(cord(stalk.getPoints(8), 0.013, 14), '#c23a2a'), ...bracts];
}

function clump(material: THREE.Material, foot: THREE.Vector3, seed: number, lean: 1 | -1, tall: number): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(foot);
  const random = dice(seed);
  const leaves = flats();
  const shapes: THREE.BufferGeometry[] = [];
  const stems = [-0.13, 0.1, -0.02, 0.16, -0.17].map((spread, i) => {
    const top = at(spread * 1.25 + (random() - 0.5) * 0.04, tall * (0.5 + random() * 0.16 + (i === 2 ? 0.22 : 0)), (i % 3) * 0.05 - 0.08);
    shapes.push(coloured(strut(at(spread * 0.35, -0.05, top.z), top, 0.022, 0.013, 5), '#4d8a3c'));
    const out = Math.sign(spread) || 1;
    const reach = 0.1 + random() * 0.09;
    const spine = new THREE.CatmullRomCurve3([top, top.clone().add(at(out * reach * 0.6, tall * 0.22, 0)), top.clone().add(at(out * reach * 1.7, tall * (0.3 - random() * 0.1), 0.01))]);
    blade(leaves, spine, 0.085 + random() * 0.025, shade(i % 2 ? '#2c7238' : '#357f3a'), shade(i % 2 ? '#3f9145' : '#4d9d47'));
    return top;
  });
  shapes.push(...spike(stems[2]!.clone().setZ(0.06), lean, tall * 0.5), ...spike(stems[0]!.clone().setY(stems[0]!.y - 0.04).setZ(0.08), -lean as 1 | -1, tall * 0.34));
  group.add(merged([leaves.build(), ...shapes], material));
  return group;
}

function makePatuju({ painted }: Materials) {
  const root = named('patuju', at(0, 0));
  // Either side of the steps, and well below the kitchen's sill.
  const clumps = [clump(painted, onGround(-7.62, -0.52), 31, -1, 0.82), clump(painted, onGround(-5.8, -0.5), 47, 1, 0.9)];
  // The left one is kept narrow, between the steps and the dog's place on the porch.
  clumps[0]!.children[0]!.scale.x = 0.85;
  root.add(...clumps);
  return {
    root,
    set(amount: number) {
      root.visible = amount > 0.001;
      for (const one of clumps) grow(one, amount);
    },
  };
}

// A hammock on the porch.

/** Where it is tied: the porch's corner post, and a hook on the wall short of the door. */
const HAMMOCK = { from: onHouse(-2.28, 1.42, 1.11), to: onHouse(-0.7, 1.42, 0.24), sag: 0.62 } as const;

function makeHammock({ woven, cordage }: Materials) {
  const middle = HAMMOCK.from.clone().lerp(HAMMOCK.to, 0.5);
  const root = named('hammock', middle);
  const from = HAMMOCK.from.clone().sub(middle);
  const to = HAMMOCK.to.clone().sub(middle);
  const axis = to.clone().sub(from).normalize();
  /** A point of the bed: `u` along it, `v` from the far edge (-1) to the near one (1), which hangs lower. */
  const bed = (u: number, v: number) => {
    const along = 0.17 + 0.66 * u;
    const full = Math.sin(Math.PI * u) ** 0.7;
    const wide = 0.06 + 0.27 * full;
    const point = from.clone().lerp(to, along);
    point.y += -4 * along * (1 - along) * HAMMOCK.sag + v * -0.42 * wide + 0.15 * v * v * full;
    point.z += v * 0.9 * wide;
    return point;
  };
  const stripes = ['#dbd0b4', '#c8323a', '#dbd0b4', '#2f8f55', '#e8a62c', '#2c5d9e', '#e8a62c', '#2f8f55', '#dbd0b4', '#c8323a', '#dbd0b4'].map(shade);
  const cloth = flats();
  const [along, across] = [22, stripes.length];
  for (let i = 0; i < along; i += 1) {
    for (let j = 0; j < across; j += 1) {
      const [u0, u1, v0, v1] = [i / along, (i + 1) / along, -1 + (2 * j) / across, -1 + (2 * (j + 1)) / across];
      cloth.quad(bed(u0, v0), bed(u1, v0), bed(u1, v1), bed(u0, v1), stripes[j]!);
    }
  }
  const cords: THREE.BufferGeometry[] = [];
  for (const [end, u] of [
    [from, 0],
    [to, 1],
  ] as const) {
    for (let k = 0; k <= 4; k += 1) cords.push(strut(end, bed(u, -1 + k / 2), 0.007, 0.007, 4));
    cords.push(new THREE.SphereGeometry(0.035, 8, 6).translate(end.x, end.y, end.z));
  }
  // Its fringe, along the edge we see.
  for (let k = 1; k < 20; k += 1) {
    const edge = bed(k / 20, 1);
    cords.push(new THREE.ConeGeometry(0.022, 0.11, 5).translate(edge.x, edge.y - 0.055, edge.z + 0.008));
    cords.push(strut(edge, bed((k + 1) / 20, 1), 0.01, 0.01, 4));
  }
  const swung = new THREE.Group();
  swung.add(mesh(tiled(cloth.build(), 0.35), woven), merged(cords, cordage));
  root.add(swung);
  return {
    root,
    set(amount: number, time: number) {
      grow(root, amount);
      swung.quaternion.setFromAxisAngle(axis, 0.13 * Math.sin(time * 1.15));
    },
  };
}

// A string of lights, from the porch post to a pole past the fire: high over all who eat there.

const LIGHTS = { from: onHouse(2.32, 1.92, 1.16), pole: -0.55, z: -0.9, top: 2.95, sag: 0.5, bulbs: 13 } as const;

function makeLights({ wood }: Materials, palette: Palette, halo: THREE.Texture) {
  const root = named('lights', at(0, 0));
  const foot = onGround(LIGHTS.pole, LIGHTS.z);
  const pole = new THREE.Group();
  pole.position.copy(foot);
  const tall = LIGHTS.top - foot.y;
  pole.add(merged([strut(at(0, -0.08), at(0, tall), 0.055, 0.038), new THREE.SphereGeometry(0.055, 8, 6).translate(0, tall, 0)], wood));
  // Strung out from the porch post towards the pole.
  const string = new THREE.Group();
  string.position.copy(LIGHTS.from);
  const end = at(LIGHTS.pole, LIGHTS.top - 0.03, LIGHTS.z).sub(LIGHTS.from);
  const hung = (part: number) => at(end.x * part, end.y * part - 4 * part * (1 - part) * LIGHTS.sag, end.z * part);
  const wires = [cord(Array.from({ length: 17 }, (_, i) => hung(i / 16)), 0.009, 40)];
  const bulbs: THREE.BufferGeometry[] = [];
  const halos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < LIGHTS.bulbs; i += 1) {
    const point = hung((i + 0.5) / LIGHTS.bulbs);
    wires.push(new THREE.CylinderGeometry(0.018, 0.022, 0.06, 6).translate(point.x, point.y - 0.03, point.z));
    bulbs.push(new THREE.SphereGeometry(0.05, 10, 8).scale(1, 1.25, 1).translate(point.x, point.y - 0.105, point.z));
    // The camera never turns, so a flat square facing it serves as a halo, and all of them are drawn at once.
    halos.push(new THREE.PlaneGeometry(0.42, 0.42).translate(point.x, point.y - 0.105, point.z + 0.07));
  }
  const dark = standard('#3a2c1c', { roughness: 0.9, emissive: '#3a2c1c', emissiveIntensity: 0.25 });
  // Near enough white for the lens to make them glow.
  const glass = new THREE.MeshBasicMaterial({ color: '#fff2d0', toneMapped: false });
  const shine = new THREE.MeshBasicMaterial({ map: halo, color: palette.warm, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const halosMesh = merged(halos, shine);
  halosMesh.renderOrder = 8;
  string.add(merged(wires, dark), merged(bulbs, glass), halosMesh);
  root.add(pole, string);
  return {
    root,
    set(amount: number, time: number) {
      root.visible = amount > 0.001;
      // The pole rises first, and the string is run out to it.
      pole.scale.y = Math.max(0.001, smooth(0, 0.5, amount));
      string.scale.setScalar(Math.max(0.001, amount));
      shine.opacity = amount * (0.55 + 0.05 * Math.sin(time * 2.3) * Math.sin(time * 5.3));
    },
  };
}

// A swing for the girls, on a frame of poles, turned so that its swinging shows.

const SWING = { x: -13.5, z: -1.2, beam: 2, turn: 0.7, rope: 1.45 } as const;

function makeSwing({ wood, cordage, painted }: Materials, palette: Palette) {
  const root = named('swing', onGround(SWING.x, SWING.z));
  root.rotation.y = SWING.turn;
  const frame: THREE.BufferGeometry[] = [strut(at(-0.8, SWING.beam), at(0.8, SWING.beam), 0.058)];
  const bindings: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const head = at(side * 0.68, SWING.beam + 0.02);
    for (const leg of [-1, 1]) frame.push(strut(at(side * 0.74, -0.08, leg * 0.42), head.clone().add(at(0, 0.08, -leg * 0.02)), 0.052, 0.042));
    frame.push(strut(at(side * 0.72, 0.7, -0.27), at(side * 0.72, 0.7, 0.27), 0.028));
    bindings.push(new THREE.TorusGeometry(0.075, 0.018, 6, 12).rotateY(Math.PI / 2).translate(head.x, head.y, 0));
  }
  const swung = new THREE.Group();
  swung.position.y = SWING.beam;
  const seat = merged([new THREE.BoxGeometry(0.62, 0.055, 0.22).translate(0, -SWING.rope, 0)], wood);
  const ropes = [-1, 1].flatMap((side) => [strut(at(side * 0.27, 0), at(side * 0.27, -SWING.rope), 0.013), new THREE.TorusGeometry(0.062, 0.012, 5, 10).rotateY(Math.PI / 2).translate(side * 0.27, 0, 0)]);
  // A ribbon for each of them, green and amber.
  const ribbons = [palette.green, palette.amber].map((colour, i) => {
    const side = i === 0 ? -1 : 1;
    const tails = [-1, 1].map((lean) => new THREE.BoxGeometry(0.035, 0.26, 0.008).translate(0, -0.13, 0).rotateZ(lean * 0.35));
    return [...tails, new THREE.SphereGeometry(0.038, 8, 6)].map((part) => coloured(part.translate(side * 0.27, -0.55, 0.02), colour));
  });
  swung.add(seat, merged(ropes, cordage), merged(ribbons.flat(), painted));
  root.add(merged(frame, wood), merged(bindings, cordage), swung);
  return {
    root,
    set(amount: number, time: number) {
      grow(root, amount);
      swung.rotation.x = 0.2 * Math.sin(time * 1.7);
    },
  };
}

// The toborochi: young, and later grown and in full flower.

const TREE = { x: -0.9, z: -2.7 } as const;
/** Its clusters of leaves and of flowers, and the petals adrift from them. */
const CLUSTERS = 40;
const PETALS = 16;

/** Its boughs, from the head of the trunk: where each bends, and where it ends. */
const BOUGHS = [
  [at(-0.62, 2.42, 0.05), at(-1.25, 2.72, 0.15)],
  [at(-0.3, 2.68, -0.05), at(-0.72, 3.34, -0.1)],
  [at(0.02, 2.75, 0.05), at(0.14, 3.5, 0.12)],
  [at(0.34, 2.58, -0.1), at(0.9, 3.2, -0.15)],
  [at(0.6, 2.32, 0.1), at(1.32, 2.6, 0.18)],
  [at(-0.05, 2.42, 0.22), at(-0.22, 2.7, 0.48)],
] as const;

/** Where its crown's clusters are, on the tree as grown: a tuft round the end of each bough, with night between them. */
function crown(): THREE.Vector3[] {
  const random = dice(63);
  return Array.from({ length: CLUSTERS }, (_, i) => {
    const [, end] = BOUGHS[i % BOUGHS.length]!;
    const out = Math.sqrt((Math.floor(i / BOUGHS.length) + 0.3) / (CLUSTERS / BOUGHS.length));
    const angle = i * 2.39996;
    return end.clone().add(at(Math.cos(angle) * out * 0.42, Math.sin(angle) * out * 0.3 + 0.05, (random() - 0.4) * 0.35));
  });
}

/** A handful of the flowers: five pink petals round a pale heart, turned outwards. */
function flowers(seed: number): THREE.BufferGeometry {
  const random = dice(seed);
  const into = flats();
  const pale = shade('#e8d5ad');
  const pinks = ['#c95a90', '#bd4680', '#d670a2', '#b23a74'].map(shade);
  for (let i = 0; i < 12; i += 1) {
    const out = Math.sqrt((i + 0.5) / 12) * 0.22;
    const angle = i * 2.39996 + random();
    const middle = at(Math.cos(angle) * out, Math.sin(angle) * out * 0.85, 0.17 - out * out * 2 + random() * 0.05);
    const facing = new THREE.Quaternion().setFromUnitVectors(at(0, 0, 1), middle.clone().setZ(0.3).normalize());
    const size = 0.085 + random() * 0.03;
    const pink = pinks[Math.floor(random() * pinks.length)]!;
    const spin = random() * 6.3;
    const point = (turn: number, far: number, lift: number) => at(Math.cos(turn) * far, Math.sin(turn) * far, lift).applyQuaternion(facing).add(middle);
    for (let k = 0; k < 5; k += 1) {
      const turn = spin + (k * Math.PI * 2) / 5;
      const [left, tip, right] = [point(turn - 0.52, size * 0.75, 0.012), point(turn, size, 0.022), point(turn + 0.52, size * 0.75, 0.012)];
      into.tri(point(0, 0, 0), left, tip, pink);
      into.tri(point(0, 0, 0), tip, right, pink);
      into.tri(point(0, 0, 0.004), point(turn - 0.55, size * 0.3, 0.014), point(turn + 0.55, size * 0.3, 0.014), pale);
    }
  }
  return into.build();
}

/** Its leaves, which spread like a hand: five leaflets from one stalk. */
function foliage(seed: number): THREE.BufferGeometry {
  const random = dice(seed);
  const into = flats();
  const greens = ['#3b7d3a', '#4d9444', '#2f6b33', '#5fa24a'].map(shade);
  for (let i = 0; i < 9; i += 1) {
    const middle = at((random() - 0.5) * 0.42, (random() - 0.5) * 0.32, (random() - 0.5) * 0.3);
    const green = greens[Math.floor(random() * greens.length)]!;
    const spin = random() * 6.3;
    for (let k = 0; k < 5; k += 1) {
      const turn = spin + (k - 2) * 0.75;
      const long = 0.19 - Math.abs(k - 2) * 0.025;
      const point = (angle: number, far: number) => at(Math.cos(angle) * far, Math.sin(angle) * far, far * 0.2).add(middle);
      into.quad(middle, point(turn - 0.24, long * 0.55), point(turn, long), point(turn + 0.24, long * 0.55), green);
    }
  }
  return into.build();
}

/** The bottle of a trunk, with its thorns. */
function trunk(): THREE.BufferGeometry[] {
  const profile = [
    [0.3, -0.08],
    [0.25, 0.08],
    [0.31, 0.32],
    [0.37, 0.68],
    [0.33, 1.05],
    [0.22, 1.45],
    [0.15, 1.85],
    [0.13, 2.15],
  ] as const;
  const around = (height: number) => {
    const next = profile.findIndex(([, y]) => y >= height);
    const [[r0, y0], [r1, y1]] = [profile[next - 1]!, profile[next]!];
    return r0 + ((r1 - r0) * (height - y0)) / (y1 - y0);
  };
  const random = dice(71);
  const thorns = Array.from({ length: 70 }, (_, i) => {
    const height = 0.2 + random() * 1.35;
    // Mostly on the side we see, round to the edges where they stand out against the night.
    const angle = -0.4 + ((i * 0.618) % 1) * (Math.PI + 0.8);
    const radius = around(height);
    const out = at(Math.cos(angle), 0.25, Math.sin(angle)).normalize();
    const from = at(Math.cos(angle) * radius * 0.96, height, Math.sin(angle) * radius * 0.96);
    return strut(from, from.clone().addScaledVector(out, 0.085), 0.03, 0.002, 5);
  });
  const bottle = new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)),
    18,
  );
  return [bottle, ...thorns].map((shape) => tiled(shape, 0.8));
}

function boughs(): THREE.BufferGeometry[] {
  const top = at(0, 2.05);
  return BOUGHS.flatMap(([bend, end]) => [tiled(strut(top, bend, 0.09, 0.055), 0.8), tiled(strut(bend, end, 0.055, 0.02), 0.8)]);
}

function makeToborochi({ bark, painted }: Materials) {
  const root = named('sapling', onGround(TREE.x, TREE.z));
  const bottle = merged(trunk(), bark);
  const spots = crown();
  const random = dice(83);
  const each = spots.map(() => ({ turn: (random() - 0.5) * 1.2, size: 0.85 + random() * 0.35, tint: new THREE.Color().setScalar(0.85 + random() * 0.25) }));
  const cluster = (name: string, geometry: THREE.BufferGeometry, count: number) => {
    const out = new THREE.InstancedMesh(geometry, painted, count);
    out.name = name;
    // Its bounds would be those of whatever size the clusters were when first measured.
    out.frustumCulled = false;
    each.slice(0, count).forEach(({ tint }, i) => out.setColorAt(i, tint));
    return out;
  };
  const leaves = cluster('leaves', foliage(91), CLUSTERS / 2);
  const bloom = cluster('blossom', flowers(97), CLUSTERS);
  const petals = new THREE.InstancedMesh(coloured(new THREE.CircleGeometry(0.038, 6).scale(1, 0.65, 1), '#cf6498'), painted, PETALS);
  petals.name = 'petals';
  petals.frustumCulled = false;
  root.add(bottle, merged(boughs(), bark), leaves, bloom, petals);

  const place = new THREE.Object3D();
  const lay = (into: THREE.InstancedMesh, i: number, where: THREE.Vector3, turn: number, size: number) => {
    place.position.copy(where);
    place.rotation.set(0, 0, turn);
    place.scale.setScalar(Math.max(0.001, size));
    place.updateMatrix();
    into.setMatrixAt(i, place.matrix);
  };
  const adrift = new THREE.Vector3();
  let [leafing, blooming] = [-1, -1];
  return {
    root,
    set(sapling: number, blossom: number, time: number) {
      const { size, girth, leaves: green, flowers: pink } = toborochiAt(sapling, blossom);
      grow(root, size);
      bottle.scale.set(girth, 1, girth);
      if (green !== leafing) {
        leafing = green;
        // The first of them, which go round all the boughs.
        for (let i = 0; i < CLUSTERS / 2; i += 1) lay(leaves, i, spots[i]!, each[i]!.turn, each[i]!.size * green);
        leaves.instanceMatrix.needsUpdate = true;
      }
      bloom.visible = petals.visible = pink > 0.001;
      if (pink !== blooming) {
        blooming = pink;
        for (let i = 0; i < CLUSTERS; i += 1) lay(bloom, i, spots[i]!, each[i]!.turn, each[i]!.size * inTurn((i * 17) % CLUSTERS, CLUSTERS, pink));
        bloom.instanceMatrix.needsUpdate = true;
      }
      if (!petals.visible) return;
      for (let i = 0; i < PETALS; i += 1) {
        const fallen = (time * (0.07 + (i % 4) * 0.008) + i * 0.618) % 1;
        const from = spots[(i * 7) % CLUSTERS]!;
        adrift.set(from.x + Math.sin(fallen * 9 + i) * 0.18, from.y * (1 - fallen) + 0.03, from.z + 0.25 + Math.cos(fallen * 7 + i) * 0.1);
        // Come and gone at nothing, so that none is seen to leap back up.
        lay(petals, i, adrift, Math.sin(time * 1.9 + i * 2), pink * Math.min(1, Math.sin(Math.PI * fallen) * 3));
      }
      petals.instanceMatrix.needsUpdate = true;
    },
  };
}

// A clay oven, left of the house.

/** The puffs of smoke in the air at once. */
const PUFFS = 8;

function makeOven({ brick, adobe, wood }: Materials, halo: THREE.Texture) {
  const root = named('oven', onGround(CLAY_OVEN.x, CLAY_OVEN.z));
  const floor = 0.62;
  const dome = new THREE.SphereGeometry(0.46, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.08, 1).translate(0, floor, 0);
  // The short throat that juts from the dome, open towards us.
  const throat = new THREE.CylinderGeometry(0.2, 0.2, 0.24, 18, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, floor, 0.4);
  const flue = new THREE.CylinderGeometry(0.06, 0.085, 0.24, 10).translate(-0.12, floor + 0.53, -0.14);
  const lip = new THREE.TorusGeometry(0.455, 0.035, 8, 32).rotateX(Math.PI / 2).translate(0, floor + 0.01, 0);
  const plinth = [new THREE.BoxGeometry(1, floor, 0.86).translate(0, floor / 2 - 0.02, 0), new THREE.BoxGeometry(1.08, 0.07, 0.94).translate(0, floor - 0.035, 0)];
  const arch = new THREE.TorusGeometry(0.2, 0.042, 8, 18, Math.PI).translate(0, floor, 0.52);
  const embers = standard('#ffa347', { emissive: '#ff7318', emissiveIntensity: 1.7, roughness: 1 });
  const mouth = mesh(new THREE.CircleGeometry(0.165, 18, 0, Math.PI), embers, 0, floor, 0.515);
  const glow = glowSprite(halo, '#ff8a2a', 0.95);
  glow.position.set(0, floor + 0.08, 0.6);
  // The baker's paddle, leant against it.
  const paddle = [strut(at(0.72, -0.02, 0.45), at(0.53, 1.12, 0.3), 0.018), new THREE.BoxGeometry(0.2, 0.24, 0.022).rotateZ(0.165).translate(0.505, 1.24, 0.29)];
  // Fed, flames lick out of its mouth and smoke goes up from the flue.
  const flames = makeFire();
  flames.root.position.set(0, floor - 0.02, 0.56);
  flames.root.scale.setScalar(0.42);
  const flueTop = at(-0.12, floor + 0.66, -0.14);
  const puffs = Array.from({ length: PUFFS }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#8a94a4', transparent: true, opacity: 0, depthWrite: false, fog: false }));
    puff.renderOrder = 6;
    return puff;
  });
  root.add(
    merged([...plinth, arch].map((shape) => tiled(shape, 0.7)), brick),
    merged([dome, throat, flue, lip].map((shape) => tiled(shape, 0.9)), adobe),
    merged(paddle.map((shape) => tiled(shape, 0.6)), wood),
    mouth,
    glow,
    flames.root,
    ...puffs,
  );
  return {
    root,
    /** `heat` 0 is banked down, 1 just fed. */
    set(amount: number, heat: number, time: number) {
      grow(root, amount);
      const flicker = 0.9 + 0.1 * Math.sin(time * 7.3) * Math.sin(time * 3.1);
      embers.emissiveIntensity = (1.7 + 2.3 * heat) * flicker;
      (glow.material as THREE.SpriteMaterial).opacity = (0.34 + 0.46 * heat) * amount * flicker;
      glow.scale.setScalar(0.95 + 0.65 * heat);
      flames.set(heat, time);
      puffs.forEach((puff, index) => {
        const part = (time * 0.32 + index / PUFFS) % 1;
        puff.visible = heat > 0.01;
        puff.position.set(flueTop.x + part * 0.5 + Math.sin(time + index * 2) * 0.06 * part, flueTop.y + part * 1.5, flueTop.z);
        puff.scale.setScalar(0.14 + part * 0.6);
        // Come and gone at nothing.
        puff.material.opacity = heat * 0.34 * Math.min(1, part * 7) * (1 - part) ** 1.3;
      });
    },
  };
}

// A blue and gold macaw on the porch rail, past the kitchen window.

function makeMacaw({ painted }: Materials) {
  const root = named('macaw', onHouse(2.08, 0.68, 1.22));
  // Turned to the left, towards the steps.
  const bird = new THREE.Group();
  bird.scale.setScalar(1.3);
  const blue = shade('#1f77d8');
  const deep = shade('#14509e');
  const gold = shade('#ffc01f');
  const egg = (radius: number, wide: number, tall: number, deepness: number) => new THREE.SphereGeometry(radius, 16, 12).scale(wide, tall, deepness);
  // Golden breast, blue back.
  const body = coloured(egg(0.085, 0.92, 1.5, 0.9), (point) => (-point.x + point.z * 0.35 > 0.012 ? gold : blue)).rotateZ(-0.3).translate(0, 0.155, 0);
  const wing = coloured(egg(0.085, 0.55, 1.45, 0.28), (point) => (point.y < -0.04 ? deep : blue)).rotateZ(-0.46).translate(0.03, 0.14, 0.072);
  const tail = [-1, 1].map((side) => coloured(strut(at(0.05, 0.07, side * 0.022), at(0.17 + side * 0.018, -0.34, side * 0.04), 0.035, 0.004, 6), side > 0 ? '#1f77d8' : '#e8a91c'));
  const feet = [-1, 1].flatMap((side) => [
    coloured(new THREE.TorusGeometry(0.022, 0.009, 6, 10).rotateY(Math.PI / 2).translate(-0.005, 0.005, side * 0.035), '#4a4648'),
    coloured(strut(at(-0.005, 0.02, side * 0.035), at(0.005, 0.07, side * 0.035), 0.011), '#4a4648'),
  ]);
  bird.add(merged([body, wing, ...tail, ...feet], painted));

  const head = new THREE.Group();
  head.position.set(-0.045, 0.29, 0);
  const crown = coloured(egg(0.066, 1.02, 1, 0.95), (point) => (point.y > 0.022 && point.x < 0.01 ? shade('#35a35c') : blue));
  const cheek = coloured(egg(0.042, 1, 0.9, 0.3).translate(-0.028, -0.004, 0.056), '#f4efe4');
  const stripes = [-0.018, 0].map((y) => coloured(new THREE.BoxGeometry(0.04, 0.004, 0.003).translate(-0.032, y, 0.069), '#1a1a1e'));
  const eye = coloured(new THREE.SphereGeometry(0.012, 8, 6).translate(-0.024, 0.018, 0.064), '#0d0d10');
  const chin = coloured(egg(0.028, 1.1, 0.7, 1.1).translate(-0.028, -0.045, 0), '#17171a');
  // A heavy black beak, hooked over.
  const beak = [
    strut(at(-0.052, 0.012), at(-0.108, -0.002), 0.031, 0.022, 8),
    strut(at(-0.108, -0.002), at(-0.12, -0.05), 0.022, 0.003, 8),
    strut(at(-0.05, -0.028), at(-0.094, -0.036), 0.018, 0.008, 8),
  ].map((shape) => coloured(shape, '#222226'));
  head.add(merged([crown, cheek, ...stripes, eye, chin, ...beak], painted));
  bird.add(head);
  root.add(bird);
  return {
    root,
    set(amount: number, time: number) {
      grow(root, amount);
      // Now and then it cocks its head to look at us.
      head.rotation.set(0.14 * Math.sin(time * 0.9), 0.4 + 0.45 * Math.sin(time * 0.43), 0.16 * Math.sin(time * 0.67));
    },
  };
}

// A telescope near the end of the jetty, trained on the sky over the lighthouse.

function makeTelescope({ wood, brass }: Materials, halo: THREE.Texture) {
  const root = named('telescope', at(2.62, DECK, -0.38));
  const head = at(0, 0.8);
  const legs = [at(-0.23, 0, 0.13), at(0.23, 0, 0.13), at(0, 0, -0.17)].map((foot) => strut(foot, head, 0.022, 0.03));
  const along = at(0.82, 0.55, -0.14).normalize();
  const middle = at(0.02, 0.91);
  /** A point of the tube, so far from its middle towards the glass. */
  const tube = (far: number) => middle.clone().addScaledVector(along, far);
  const barrel = [
    strut(tube(-0.3), tube(0.3), 0.055, 0.072, 14),
    // The hood over the glass, and the eyepiece.
    strut(tube(0.28), tube(0.44), 0.088, 0.088, 14),
    strut(tube(-0.43), tube(-0.29), 0.028, 0.034, 10),
    strut(tube(-0.47), tube(-0.43), 0.04, 0.04, 10),
    // A finder on its back.
    strut(tube(-0.16).add(at(-0.055, 0.095)), tube(0.1).add(at(-0.055, 0.095)), 0.019, 0.022, 8),
    strut(tube(-0.08), tube(-0.08).add(at(-0.055, 0.095)), 0.008),
    strut(head, tube(-0.02), 0.024),
    new THREE.SphereGeometry(0.045, 10, 8).translate(head.x, head.y, head.z),
  ];
  const bands = [-0.3, 0.02, 0.44].map((far) => strut(tube(far - 0.018), tube(far + 0.018), far > 0.4 ? 0.096 : 0.076, far > 0.4 ? 0.096 : 0.076, 14));
  const dark = standard('#4a2e18', { roughness: 0.5, metalness: 0.3, emissive: '#2a1808', emissiveIntensity: 0.6 });
  const glint = glowSprite(halo, '#cfe0ff', 0.24);
  glint.position.copy(tube(0.46)).add(at(0, 0, 0.09));
  root.add(merged(legs.map((leg) => tiled(leg, 0.5)), wood), merged(barrel, brass), merged(bands, dark), glint);
  return {
    root,
    set(amount: number, time: number) {
      grow(root, amount);
      (glint.material as THREE.SpriteMaterial).opacity = amount * (0.22 + 0.6 * Math.max(0, Math.sin(time * 0.8)) ** 12);
    },
  };
}

// Fileteado from Buenos Aires, on both sides of the boat below the gunwale.

/** The painting: scrolls and acanthus leaves mirrored about a flower, ribbons of sky blue and white, and fine lines. */
function filete(context: CanvasRenderingContext2D): void {
  const [wide, tall] = [2048, 128];
  const middle = tall / 2;
  context.fillStyle = '#151a34';
  context.fillRect(0, 0, wide, tall);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const line = (y: number, colour: string, thick: number) => {
    context.fillStyle = colour;
    context.fillRect(0, y - thick / 2, wide, thick);
  };
  for (const [from, turn] of [
    [0, 1],
    [tall, -1],
  ] as const) {
    line(from + turn * 6, '#d9a536', 8);
    line(from + turn * 16, '#e9e2cc', 3);
    line(from + turn * 22, '#b8342c', 3);
  }
  /** A stroke thrice over, dark to light, so that it stands out from the ground as the painters make it. */
  const relief = (trace: () => void, thick: number) => {
    for (const [colour, width, lift] of [
      ['#8a5a16', thick, 0],
      ['#d9a536', thick * 0.66, -1],
      ['#f3d67e', thick * 0.24, -2.5],
    ] as const) {
      context.save();
      context.translate(0, lift);
      context.strokeStyle = colour;
      context.lineWidth = width;
      context.beginPath();
      trace();
      context.stroke();
      context.restore();
    }
  };
  const leaf = (x: number, y: number, angle: number, long: number, colour: string) => {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = colour;
    context.strokeStyle = '#e9e2cc';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, 0);
    context.bezierCurveTo(long * 0.25, -long * 0.5, long * 0.75, -long * 0.34, long, 0);
    context.bezierCurveTo(long * 0.7, -long * 0.04, long * 0.4, long * 0.2, 0, 0);
    context.fill();
    context.stroke();
    context.restore();
  };
  const dot = (x: number, y: number, radius: number, colour: string) => {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  };
  for (const side of [-1, 1]) {
    context.save();
    context.translate(wide / 2, 0);
    context.scale(side, 1);
    for (let k = 0; k < 4; k += 1) {
      const x = 62 + k * 205;
      const turn = k % 2 ? -1 : 1;
      context.save();
      context.translate(x, middle);
      context.scale(1, turn);
      leaf(36, 8, 0.45, 70, k % 2 ? '#2e8a5c' : '#b8342c');
      leaf(70, 0, -0.62, 62, k % 2 ? '#b8342c' : '#2e8a5c');
      // The long stem, running into its scroll.
      relief(() => {
        context.moveTo(0, -4);
        context.bezierCurveTo(50, 34, 100, 30, 140, -8);
        for (let step = 0; step <= 34; step += 1) {
          const round = step / 34;
          const angle = Math.PI * 1.08 + round * Math.PI * 2.7;
          const radius = 33 * (1 - round * 0.72);
          context.lineTo(171 + Math.cos(angle) * radius, -4 + Math.sin(angle) * radius);
        }
      }, 12);
      dot(171, -4, 7, '#f3d67e');
      for (let i = 0; i < 3; i += 1) dot(14 + i * 17, -24 - i * 3, 5 - i, '#e9e2cc');
      context.restore();
    }
    // Ribbons of the colours of Argentina at the ends.
    for (const [offset, colour] of [
      [-13, '#6fb4e8'],
      [0, '#f2efe4'],
      [13, '#6fb4e8'],
    ] as const) {
      context.strokeStyle = colour;
      context.lineWidth = 13;
      context.beginPath();
      context.moveTo(890, middle + offset);
      context.bezierCurveTo(930, middle + offset - 26, 960, middle + offset + 26, 1010, middle + offset * 0.4);
      context.stroke();
    }
    context.restore();
  }
  // The flower at its heart.
  for (let i = 0; i < 8; i += 1) leaf(wide / 2, middle, (i * Math.PI) / 4, i % 2 ? 40 : 54, i % 2 ? '#6fb4e8' : '#c8362e');
  dot(wide / 2, middle, 14, '#f3d67e');
  dot(wide / 2, middle, 6, '#b8342c');
}

/** A band laid on the hull: from near the stern to near the bow, coming to a point at both, just under the gunwale. */
function band(side: 1 | -1): THREE.BufferGeometry {
  const [along, up] = [72, 8];
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  const on = (s: number, t: number) => new THREE.Vector3(...skin(s, t));
  for (let i = 0; i <= along; i += 1) {
    const part = i / along;
    const s = -0.9 + 1.76 * part;
    const half = 0.12 * Math.min(1, Math.sin(Math.PI * (0.015 + 0.97 * part)) * 2.4);
    for (let j = 0; j <= up; j += 1) {
      const t = side * (0.805 + half * ((2 * j) / up - 1));
      const out = on(s + 0.002, t).sub(on(s - 0.002, t)).cross(on(s, t + 0.002).sub(on(s, t - 0.002)));
      out.normalize();
      // Off the planks by a hair, outwards.
      if (out.z * side < 0) out.negate();
      points.push(...on(s, t).addScaledVector(out, 0.012).toArray());
      uvs.push(part, j / up);
    }
  }
  for (let i = 0; i < along; i += 1) {
    for (let j = 0; j < up; j += 1) {
      const a = i * (up + 1) + j;
      const b = a + up + 1;
      // `j` runs towards the gunwale on both sides, so one side is wound the other way round.
      if (side > 0) faces.push(a, b, a + 1, b, b + 1, a + 1);
      else faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function makeFileteado() {
  const map = paint(2048, 128, filete);
  const material = standard('#ffffff', { map, roughness: 0.45, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.24 });
  const painted = { value: 0 };
  // Painted on from the middle outwards, as far as it has come in.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPainted = painted;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPainted;')
      .replace('#include <map_fragment>', 'if (abs(vMapUv.x - 0.5) * 2.0 > uPainted) discard;\n#include <map_fragment>');
  };
  material.customProgramCacheKey = () => 'fileteado';
  const both = merged([band(1), band(-1)], material);
  // Laid 12 mm off the hull, it would only shade the planks under it in stripes.
  both.userData.noShadow = true;
  both.receiveShadow = true;
  both.userData.painted = painted;
  const root = named('fileteado', at(0, 0));
  root.add(both);
  return {
    root,
    set(amount: number) {
      root.visible = amount > 0.001;
      painted.value = amount;
    },
  };
}

export function makeGifts(palette: Palette, halo: THREE.Texture): GiftsModel {
  const made = materials();
  const patuju = makePatuju(made);
  const hammock = makeHammock(made);
  const fileteado = makeFileteado();
  const lights = makeLights(made, palette, halo);
  const swing = makeSwing(made, palette);
  const tree = makeToborochi(made);
  const oven = makeOven(made, halo);
  const macaw = makeMacaw(made);
  const telescope = makeTelescope(made, halo);

  const ashore = new THREE.Group();
  ashore.add(patuju.root, hammock.root, lights.root, swing.root, tree.root, oven.root, macaw.root, telescope.root);
  const aboard = new THREE.Group();
  aboard.add(fileteado.root);
  solid(ashore);
  solid(aboard);

  return {
    ashore,
    aboard,
    set({ gifts, home, time }) {
      patuju.set(amountOf(gifts, 'patuju'));
      hammock.set(amountOf(gifts, 'hammock'), time);
      fileteado.set(amountOf(gifts, 'fileteado'));
      lights.set(amountOf(gifts, 'lights'), time);
      swing.set(amountOf(gifts, 'swing'), time);
      tree.set(amountOf(gifts, 'sapling'), amountOf(gifts, 'blossom'), time);
      oven.set(amountOf(gifts, 'oven'), home.clay, time);
      macaw.set(amountOf(gifts, 'macaw'), time);
      telescope.set(amountOf(gifts, 'telescope'), time);
    },
  };
}
