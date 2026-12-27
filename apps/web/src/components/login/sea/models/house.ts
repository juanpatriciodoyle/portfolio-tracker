/**
 * The house on its posts, as a model maker would build it: separate boards with worn edges, a shingled roof and awning,
 * a chimney of dressed stone, the porch with its rail and steps, the door on its hinge, curtains, and slatted shutters.
 * In the house's own metres: `x` from its middle, `y` above still water, `z` towards us from its middle. The kitchen
 * behind the wide window is in `kitchen.ts`.
 */
import * as THREE from 'three';
import { HOUSE_FLOOR } from '../../../../lib/sea/mother';
import { BEACH, PLACES } from '../../../../lib/sea/world';
import { mesh, standard } from './materials';
import { surface, tiled } from './surfaces';
import { board, grained, joiner, shingle, worn, WOOD, type Joiner } from './timber';

export const FLOOR = HOUSE_FLOOR - 0.05;
export const Z = -1.9;
/** The kitchen window. */
export const WINDOW = { from: 0.47, to: 1.77, sill: FLOOR + 0.62, lintel: FLOOR + 1.82 } as const;
export const DOOR = { from: -0.51, to: 0.21, top: FLOOR + 1.58 } as const;
/** The two slopes of the roof: their pitch, and their length from eave to ridge. */
export const ROOF = { pitch: Math.atan2(1.32, 2.1), slope: Math.hypot(2.1, 1.32) + 0.34 } as const;
/** Where the smoke leaves the chimney, in home's metres. */
export const CHIMNEY_TOP = [PLACES.house + 1.15, FLOOR + 3.62, Z - 0.8] as const;

/** The floor inside and out, and the foot and head of the walls. */
const BOTTOM = FLOOR + 0.045;
const TOP = FLOOR + 2.095;
/** A wall board's width, and the gap that shows it is one. */
const BOARD = 0.19;
const GAP = 0.012;
/** The front walls' boards, and the dark behind their gaps. */
const FACE = 0.1725;
const BEHIND = 0.125;

export interface Shutter {
  hinge: THREE.Group;
  side: number;
  /** The kitchen's open; the others stay shut. */
  kitchen: boolean;
}

export interface House {
  root: THREE.Group;
  /** The door on its hinge. */
  door: THREE.Group;
  shutters: Shutter[];
  /** The glass of the attic window, which brightens while she watches from it. */
  attic: THREE.MeshStandardMaterial;
}

/**
 * A curtain `wide` by `tall`, hung from the origin and reaching towards `side`, gathered in by a tie at `tie` of the way
 * down (none at 2), in soft folds `deep`.
 */
function curtain(wide: number, tall: number, side: number, tie: number, deep: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, 16, 12);
  const position = geometry.attributes.position!;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const across = position.getX(i) + 0.5;
    const down = 0.5 - position.getY(i);
    const gathered = 1 - 0.6 * Math.exp(-(((down - tie) / 0.17) ** 2));
    const fold = Math.sin(across * Math.PI * 7);
    position.setXYZ(i, side * across * wide * gathered, -down * tall, fold * deep * (0.55 + 0.45 * gathered));
    colours.fill(0.86 + fold * 0.22, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return tiled(geometry, 0.2);
}

export function makeHouse(random: () => number): House {
  const root = new THREE.Group();
  root.position.set(PLACES.house, 0, Z);
  const join = joiner();
  const shade = () => 0.8 + random() * 0.36;

  const walls = surface('wood', '#8a6a4c', { vertexColors: true, roughness: 0.9 });
  const dark = surface('wood', '#4a321f', { vertexColors: true, roughness: 0.8 });
  const old = surface('wood', '#6d5338', { vertexColors: true, roughness: 0.95 });
  const roofing = surface('wood', '#634239', { vertexColors: true, roughness: 0.85, bump: 1 });
  const stone = surface('rock', '#77706a', { vertexColors: true, roughness: 0.95, bump: 1 });
  const linen = surface('cloth', '#b4533c', { vertexColors: true, roughness: 1, shine: 0.22, side: THREE.DoubleSide });
  const lace = surface('cloth', '#d8ae74', { vertexColors: true, roughness: 1, shine: 0.3, side: THREE.DoubleSide });
  const iron = standard('#2a2d31', { metalness: 0.75, roughness: 0.45 });

  /** A board or beam, its middle at `at`. */
  const beam = (material: THREE.Material, size: [number, number, number], at: [number, number, number], tint = shade(), bevel?: number) =>
    join.add(material, board(random, size, undefined, bevel).translate(...at), tint);
  /** A round timber standing upright. */
  const pole = (top: number, bottom: number, tall: number, at: [number, number, number]) =>
    join.add(dark, grained(new THREE.CylinderGeometry(top, bottom, tall, 10), 1).translate(...at), shade());
  /** A plain flat-sided block: what is seen only through a gap, or hardly at all. */
  const block = (material: THREE.Material, size: [number, number, number], at: [number, number, number], tint: number) =>
    join.add(material, grained(new THREE.BoxGeometry(...size), 0, WOOD).translate(...at), tint);

  // The porch and the floor: boards running back to front, their ends towards us.
  for (let i = 0; i < 24; i += 1) {
    const length = 2.5 - random() * 0.03;
    join.add(old, board(random, [0.188, 0.09, length], 2, 0.012, 0.005).translate(-2.3 + i * 0.2, FLOOR + 0.005, 1.25 - random() * 0.02 - length / 2), shade());
  }
  beam(dark, [4.8, 0.08, 0.08], [0, FLOOR - 0.08, 1.16]);

  // Its posts, braced in the outer bays.
  for (const x of [-2.2, -0.75, 0.75, 2.2]) for (const z of [-0.95, 0.95]) pole(0.085, 0.1, FLOOR - BEACH + 0.15, [x, (FLOOR + BEACH) / 2 - 0.08, z]);
  const rise = FLOOR - BEACH - 0.12;
  for (const x of [-1.475, 1.475]) {
    for (const way of [-1, 1]) join.add(old, board(random, [Math.hypot(1.45, rise), 0.06, 0.04]).rotateZ(way * Math.atan2(rise, 1.45)).translate(x, BEACH + rise / 2 + 0.03, 1.0 + way * 0.025), shade() * 0.85);
  }

  // The front wall, set back so there is a porch before it, with a door and the kitchen window cut through it.
  const clad = (x0: number, x1: number, y0: number, y1: number) => {
    const count = Math.max(1, Math.round((x1 - x0) / BOARD));
    const wide = (x1 - x0) / count;
    for (let i = 0; i < count; i += 1) {
      join.add(walls, board(random, [wide - GAP, y1 - y0, 0.055], 1, 0.009).translate(x0 + wide * (i + 0.5), (y0 + y1) / 2, FACE + (random() - 0.5) * 0.008), shade());
    }
    block(dark, [x1 - x0, y1 - y0, 0.04], [(x0 + x1) / 2, (y0 + y1) / 2, BEHIND], 0.4);
  };
  clad(-2.05, DOOR.from, BOTTOM, TOP);
  clad(DOOR.from, DOOR.to, DOOR.top, TOP);
  clad(DOOR.to, WINDOW.from, BOTTOM, TOP);
  clad(WINDOW.from, WINDOW.to, BOTTOM, WINDOW.sill);
  clad(WINDOW.from, WINDOW.to, WINDOW.lintel, TOP);
  clad(WINDOW.to, 2.05, BOTTOM, TOP);
  // The sides and the back.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) beam(walls, [0.05, 2.05, 0.19], [side * 2.025, FLOOR + 1.07, -1.2 + i * 0.2]);
    block(dark, [0.04, 2.05, 1.4], [side * 1.975, FLOOR + 1.07, -0.6], 0.4);
    beam(dark, [0.13, 2.1, 0.13], [side * 2.06, FLOOR + 1.08, 0.2], 1, 0.018);
  }
  block(walls, [4.1, 2.05, 0.1], [0, FLOOR + 1.07, -1.25], 0.7);
  for (const [from, to] of [
    [-2.0, DOOR.from - 0.08],
    [DOOR.to + 0.08, 2.0],
  ] as const) {
    beam(dark, [to - from, 0.075, 0.04], [(from + to) / 2, BOTTOM + 0.038, 0.212], 0.9);
  }

  // The gable: upright boards cut to the pitch of the roof.
  const gable = new THREE.Shape();
  gable.moveTo(-2.1, 0);
  gable.lineTo(0, 1.32);
  gable.lineTo(2.1, 0);
  gable.lineTo(-2.1, 0);
  join.add(dark, grained(new THREE.ExtrudeGeometry(gable, { depth: 1.44, bevelEnabled: false }), 0).translate(0, TOP - 0.005, -1.3), 0.4);
  const under = (x: number) => Math.max(0, 1.32 * (1 - Math.abs(x) / 2.1));
  const across = 2.1 / 11;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i += 1) {
      const x = side * across * (i + 0.5);
      const tall = under(x);
      const piece = worn([across - GAP, tall, 0.055], random, 0.009);
      const position = piece.attributes.position!;
      for (let k = 0; k < position.count; k += 1) {
        if (position.getY(k) > 0) position.setY(k, position.getY(k) + under(x + position.getX(k)) - tall);
      }
      piece.computeVertexNormals();
      join.add(walls, grained(piece, 1, WOOD, [random(), random()]).translate(x, TOP - 0.005 + tall / 2, FACE), shade());
    }
  }
  beam(dark, [4.2, 0.08, 0.05], [0, TOP, 0.215], 0.9);

  // The roof: a deck on each slope, shingled from the eave up, and a board along its front edge.
  const { pitch, slope } = ROOF;
  for (const side of [-1, 1]) {
    const set = (piece: THREE.BufferGeometry) => piece.rotateZ(-side * pitch).translate(side * 1.18, FLOOR + 2.72, -0.45);
    join.add(dark, set(grained(new THREE.BoxGeometry(slope, 0.07, 2.15), 0).translate(0, -0.02, 0)), 0.7);
    join.add(dark, set(board(random, [slope, 0.1, 0.045]).translate(0, -0.025, 1.085)), 1.1);
    for (let row = 0; row < Math.floor(slope / 0.2); row += 1) {
      /** How far down the slope from its middle. */
      const down = -slope / 2 + 0.2 * (row + 0.5);
      for (let z = -1.08 - (row % 2) * 0.08; z < 1.08; ) {
        const wide = Math.min(0.15 + random() * 0.09, 1.12 - z);
        const piece = shingle(0.27 + random() * 0.035, wide - 0.009, 0.022);
        if (side < 0) piece.rotateY(Math.PI);
        // Its butt stands proud of the row below.
        const laid = grained(piece, 0, WOOD, [random(), random()]).rotateZ(side * 0.09);
        join.add(roofing, set(laid.translate(side * (down + (random() - 0.5) * 0.022), 0.04, z + wide / 2)), shade());
        z += wide;
      }
    }
  }
  beam(dark, [0.12, 0.07, 2.24], [0, FLOOR + 3.49, -0.45], 0.9, 0.02);

  // The awning over the porch, shingled likewise.
  const slant = (piece: THREE.BufferGeometry) => piece.rotateX(0.17).translate(0, FLOOR + 2.02, 0.68);
  join.add(dark, slant(grained(new THREE.BoxGeometry(4.9, 0.055, 1.25), 0).translate(0, -0.018, 0)), 0.7);
  join.add(dark, slant(board(random, [4.92, 0.07, 0.035]).translate(0, -0.022, 0.63)), 1);
  for (let row = 0; row < 6; row += 1) {
    for (let x = -2.47 - (row % 2) * 0.09; x < 2.47; ) {
      const wide = Math.min(0.16 + random() * 0.08, 2.5 - x);
      const piece = shingle(0.27 + random() * 0.03, wide - 0.01, 0.018).rotateY(-Math.PI / 2);
      const laid = grained(piece, 2, WOOD, [random(), random()]).rotateX(-0.08);
      join.add(roofing, slant(laid.translate(x + wide / 2, 0.026, -0.52 + row * 0.205 + (random() - 0.5) * 0.02)), shade());
      x += wide;
    }
  }

  // Porch posts and their braces, the rail and the steps down.
  for (const side of [-1, 1]) {
    beam(dark, [0.1, 1.94, 0.1], [side * 2.32, FLOOR + 0.98, 1.14], 1, 0.022);
    join.add(dark, board(random, [0.34, 0.055, 0.05]).rotateZ(side * -Math.PI / 4).translate(side * 2.18, FLOOR + 1.78, 1.14), 1);
  }
  for (let x = -2.3; x <= 2.31; x += 0.29) {
    if (x > -0.62 && x < 0.34) continue;
    beam(old, [0.05, 0.56, 0.05], [x, FLOOR + 0.33, 1.17]);
  }
  for (const [x, wide] of [
    [-1.48, 1.7],
    [1.33, 1.95],
  ] as const) {
    beam(old, [wide, 0.08, 0.1], [x, FLOOR + 0.64, 1.17], shade(), 0.018);
  }
  for (let step = 0; step < 3; step += 1) beam(old, [0.9, 0.07, 0.3], [-0.15, FLOOR - 0.2 - step * 0.2, 1.38 + step * 0.24], shade(), 0.015);
  for (const side of [-1, 1]) join.add(dark, board(random, [0.05, 0.1, 0.94]).rotateX(Math.atan2(0.6, 0.73)).translate(-0.15 + side * 0.47, FLOOR - 0.4, 1.6), 0.9);

  // The chimney: dressed stones laid in courses round a core of mortar.
  block(stone, [0.3, 1.02, 0.3], [1.15, FLOOR + 2.98, -0.8], 0.45);
  const dressed = (size: [number, number, number], x: number, y: number, z: number) =>
    join.add(stone, tiled(worn(size, random, 0.018, 0.012), 0.55).translate(1.15 + x, y, -0.8 + z), 0.72 + random() * 0.55);
  for (let course = 0; course < 9; course += 1) {
    const y = FLOOR + 2.53 + course * 0.11;
    const split = 0.36 * (0.5 + (course % 2 ? 0.15 : -0.15) + (random() - 0.5) * 0.08);
    for (const z of [-0.148, 0.148]) {
      dressed([split - 0.012, 0.098, 0.07], -0.18 + split / 2, y, z);
      dressed([0.36 - split - 0.012, 0.098, 0.07], -0.18 + split + (0.36 - split) / 2, y, z);
    }
    for (const x of [-0.148, 0.148]) dressed([0.07, 0.098, 0.21], x, y, 0);
  }
  dressed([0.47, 0.09, 0.47], 0, FLOOR + 3.52, 0);

  // The frames of the door and of the open window.
  for (const x of [DOOR.from - 0.04, DOOR.to + 0.04]) beam(dark, [0.08, DOOR.top - BOTTOM, 0.08], [x, (DOOR.top + BOTTOM) / 2, 0.2], 1);
  beam(dark, [DOOR.to - DOOR.from + 0.18, 0.09, 0.09], [(DOOR.from + DOOR.to) / 2, DOOR.top + 0.02, 0.2], 1, 0.014);
  const middle = (WINDOW.from + WINDOW.to) / 2;
  const tall = WINDOW.lintel - WINDOW.sill;
  beam(dark, [WINDOW.to - WINDOW.from + 0.14, 0.08, 0.08], [middle, WINDOW.lintel + 0.02, 0.22], 1, 0.014);
  beam(dark, [WINDOW.to - WINDOW.from + 0.22, 0.09, 0.13], [middle, WINDOW.sill - 0.02, 0.23], 1, 0.018);
  for (const x of [WINDOW.from - 0.02, WINDOW.to + 0.02]) beam(dark, [0.08, tall, 0.08], [x, (WINDOW.sill + WINDOW.lintel) / 2, 0.22], 1);

  // Its curtains, tied back, and a short frill from the lintel.
  join.add(dark, new THREE.CylinderGeometry(0.008, 0.008, WINDOW.to - WINDOW.from, 6).rotateZ(Math.PI / 2).translate(middle, WINDOW.lintel - 0.03, 0.08), 0.8);
  for (const [x, side] of [
    [WINDOW.from, 1],
    [WINDOW.to, -1],
  ] as const) {
    join.add(linen, curtain(0.2, 0.86, side, 0.66, 0.018).translate(x, WINDOW.lintel - 0.03, 0.078));
    join.add(lace, tiled(new THREE.BoxGeometry(0.1, 0.035, 0.05), 0.2).translate(x + side * 0.043, WINDOW.lintel - 0.6, 0.082), 1);
  }
  const frill = new THREE.PlaneGeometry(WINDOW.to - WINDOW.from, 0.11, 40, 1);
  const hem = frill.attributes.position!;
  for (let i = 0; i < hem.count; i += 1) {
    const at = hem.getX(i) / (WINDOW.to - WINDOW.from) + 0.5;
    if (hem.getY(i) < 0) hem.setY(i, hem.getY(i) - Math.abs(Math.sin(at * Math.PI * 8)) * 0.035 + 0.02);
    hem.setZ(i, Math.sin(at * Math.PI * 26) * 0.008);
  }
  frill.computeVertexNormals();
  join.add(linen, tiled(frill, 0.2).translate(middle, WINDOW.lintel - 0.075, 0.095), 1.1);

  // The two lit windows: warm glass, curtains within, and the frame and bars before them.
  const rosy = standard('#f2e7d0', { emissive: '#ffb257', emissiveIntensity: 1.25, roughness: 0.6 });
  const attic = rosy.clone();
  for (const [x, y, wide, high, glass] of [
    [-1.28, FLOOR + 1.12, 0.72, 0.78, rosy],
    [0, FLOOR + 2.62, 0.46, 0.46, attic],
  ] as const) {
    root.add(mesh(new THREE.PlaneGeometry(wide, high), glass, x, y, 0.215));
    for (const side of [-1, 1]) join.add(lace, curtain(wide * 0.36, high, -side, 0.62, 0.005).translate(x + (side * wide) / 2, y + high / 2, 0.224));
    for (const [w, h, dx, dy, bevel] of [
      [wide + 0.1, 0.07, 0, high / 2, 0.012],
      [wide + 0.16, 0.09, 0, -high / 2, 0.016],
      [0.07, high, -wide / 2, 0, 0.012],
      [0.07, high, wide / 2, 0, 0.012],
      [0.035, high, 0, 0, 0.006],
      [wide, 0.035, 0, 0, 0.006],
    ] as const) {
      beam(dark, [w, h, 0.05], [x + dx, y + dy, 0.232], 1, bevel);
    }
  }
  join.build(root);

  // The door, on its hinge: four boards, two ledges and a brace, held by iron straps.
  const door = new THREE.Group();
  door.position.set(DOOR.from, 0, 0.16);
  const leaf = joiner();
  const wood = surface('wood', '#76503a', { vertexColors: true, roughness: 0.85 });
  const [wide, high] = [DOOR.to - DOOR.from, DOOR.top - BOTTOM];
  for (let i = 0; i < 4; i += 1) leaf.add(wood, board(random, [wide / 4 - 0.006, high, 0.045], 1, 0.008).translate((wide / 4) * (i + 0.5), BOTTOM + high / 2, 0), shade());
  for (const y of [BOTTOM + 0.22, DOOR.top - 0.22]) {
    leaf.add(wood, board(random, [wide - 0.05, 0.09, 0.022]).translate(wide / 2, y, 0.03), 0.85);
    leaf.add(iron, new THREE.BoxGeometry(wide * 0.62, 0.028, 0.012).translate(wide * 0.31, y, 0.045));
  }
  leaf.add(wood, board(random, [Math.hypot(wide - 0.14, high - 0.56), 0.07, 0.02]).rotateZ(Math.atan2(high - 0.56, wide - 0.14)).translate(wide / 2, BOTTOM + high / 2, 0.028), 0.85);
  leaf.build(door);
  door.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), standard('#c69a4e', { metalness: 0.7, roughness: 0.3 }), wide - 0.12, FLOOR + 0.78, 0.055));
  root.add(door);

  // Shutters on every window, closed, with light between their slats.
  const paintwork = surface('wood', '#3f6b63', { vertexColors: true, roughness: 0.8, shine: 0.05, side: THREE.DoubleSide });
  const shutters = (
    [
      [-1.28, FLOOR + 1.12, 0.72, 0.78, false],
      [middle, (WINDOW.sill + WINDOW.lintel) / 2, WINDOW.to - WINDOW.from, tall, true],
      [0, FLOOR + 2.62, 0.46, 0.46, false],
    ] as const
  ).flatMap(([x, y, width, height, kitchen]) =>
    [-1, 1].map((side) => {
      const hinge = new THREE.Group();
      hinge.position.set(x + (side * width) / 2, y, 0.27);
      const half = width / 2;
      const centre = (-side * half) / 2;
      const panel: Joiner = joiner();
      // Two stiles and two rails (three on the tall ones), and the slats between them.
      for (const at of [-1, 1]) {
        panel.add(paintwork, board(random, [0.042, height, 0.038], 1, 0.007).translate(centre + at * (half / 2 - 0.021), 0, 0), shade());
        panel.add(paintwork, board(random, [half, 0.052, 0.04], 0, 0.007).translate(centre, at * (height / 2 - 0.026), 0), shade());
        panel.add(iron, new THREE.BoxGeometry(half * 0.66, 0.022, 0.012).translate(-side * half * 0.33, at * (height / 2 - 0.026), 0.026));
      }
      if (kitchen) panel.add(paintwork, board(random, [half, 0.05, 0.04], 0, 0.007).translate(centre, 0, 0), shade());
      const slats = Math.round((height - 0.1) / 0.085);
      for (let k = 0; k < slats; k += 1) {
        const up = -height / 2 + 0.075 + k * ((height - 0.15) / Math.max(1, slats - 1));
        panel.add(paintwork, board(random, [half - 0.075, 0.056, 0.014], 0, 0.005, 0.002).rotateX(-0.35).translate(centre, up, 0), shade());
      }
      panel.build(hinge);
      root.add(hinge);
      return { hinge, side, kitchen };
    }),
  );

  return { root, door, shutters, attic };
}
