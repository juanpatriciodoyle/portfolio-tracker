/**
 * The lighthouse as it is seen from outside, after Les Éclaireurs in Ushuaia: a granite foot, a brick tower in red, white
 * and red, an iron gallery, a lamp in a lens of glass rings and a dome of copper over it.
 */
import * as THREE from 'three';
import { lerp } from '../../../../lib/sea/math';
import { LAMP_HEIGHT, TOWER, towerRadius } from '../../../../lib/sea/tower';
import { ROCK } from '../../../../lib/sea/world';
import { batch, halfShaft, painted, type Batch } from './masonry';
import { standard, type Palette } from './materials';
import { relief, surface, tiled } from './surfaces';

const { base: BASE, gallery: GALLERY } = TOWER;
/** Where the paint changes: red at the foot, white, and red again under the gallery. */
const BANDS = [BASE, lerp(BASE, GALLERY, 0.34), lerp(BASE, GALLERY, 0.67), GALLERY] as const;
/** Metres of brickwork to one tile of its photograph. */
const BRICKS = 1.5;
/** Its windows, and where the door stands: how far right of the middle of the tower. */
const WINDOWS = { x: 0.35, y: [4.6, 6.9] } as const;
const DOOR = { x: 0.1, wide: 0.62, tall: 1.125 } as const;
/** The gallery's floor, which he steps out onto, and its rail. */
const DECK_TOP = GALLERY + 0.11;
const RAIL = { radius: 1.3, posts: 22, top: GALLERY + 0.74 } as const;

export interface Outside {
  /** What stays as the tower opens. */
  stays: THREE.Group;
  /** The half of the tower that looks our way: every mesh in it has a material of its own, to fade. */
  front: THREE.Group;
  /** The windows and the lamp as it is lit (0 to 1), and the lens as the crank has turned it (radians). */
  set(lit: number, crank: number): void;
}

/** A course of dressed blocks round the foot, from `inner` to `outer`, each with its edges worked. */
function course(into: Batch, material: THREE.Material, [from, to]: readonly [number, number], outer: number, inner: number, count: number, offset: number) {
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i += 1) {
    const [start, end] = [offset + i * step, offset + (i + 1) * step - 0.014 / outer];
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outer, start, end, false);
    shape.absarc(0, 0, inner, end, start, true);
    const bevel = 0.012;
    const block = new THREE.ExtrudeGeometry(shape, { depth: to - from - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 3 });
    block.rotateX(-Math.PI / 2).translate(0, from + bevel, 0);
    into.add(material, tiled(block, 1.3));
  }
}

/** Swaps across and up, for boards that stand. */
function upright(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = shape.attributes.uv!;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getY(i), uv.getX(i));
  return shape;
}

/** A tube along points in the upright plane, `[out, up]`, to be turned round the tower's middle. */
const along = (points: readonly (readonly [number, number])[], thick: number, parts = 14): THREE.TubeGeometry =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([out, up]) => new THREE.Vector3(out, up, 0))), parts, thick, 5);

const level = (radius: number, thick: number, round = 48): THREE.TorusGeometry => new THREE.TorusGeometry(radius, thick, 6, round).rotateX(Math.PI / 2);
const post = (radius: number, tall: number, sides = 6): THREE.CylinderGeometry => new THREE.CylinderGeometry(radius, radius, tall, sides);

/** The half that faces us: brick, the door in its arch of granite, and two windows. */
function makeFront(): { front: THREE.Group; pane: THREE.MeshStandardMaterial } {
  const front = new THREE.Group();
  front.name = 'front';
  const red = painted(surface('brick', '#8f3b2e', { shine: 0.09, bump: 1.1 }), 0.6);
  const white = painted(surface('brick', '#c4beb0', { shine: 0.06, bump: 1.1 }), 0.45);
  const granite = surface('rock', '#918b82', { shine: 0.08 });
  const oak = surface('planks', '#66442c', { shine: 0.14, bump: 0.6 });
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.5, emissive: '#0b1016' });
  const pane = standard('#8a7a60', { emissive: '#ffb257', emissiveIntensity: 0 });
  const shapes = batch()
    .add(red, halfShaft(BANDS[0], BANDS[1], true, BRICKS))
    .add(white, halfShaft(BANDS[1], BANDS[2], true, BRICKS))
    .add(red, halfShaft(BANDS[2], BANDS[3], true, BRICKS));

  /** Lays a part at `out` from the middle and `x` along, set round the tower as far as its middle line is. */
  const hang = (x: number, y: number) => {
    const out = towerRadius(y);
    const angle = Math.asin(x / out);
    return (material: THREE.Material, shape: THREE.BufferGeometry, across: number, up: number, deep: number) =>
      shapes.add(material, shape.translate(across, up, out + deep), 0, y, 0, [0, angle, 0]);
  };

  // The wall leans back as it rises: each part stands proud enough of it at its foot.
  const door = hang(DOOR.x, BASE + 0.5);
  const sill = -0.5;
  door(oak, upright(tiled(new THREE.BoxGeometry(DOOR.wide, DOOR.tall + 0.03, 0.1), 1.6)), 0, sill + DOOR.tall / 2, -0.005);
  door(oak, upright(tiled(new THREE.CircleGeometry(DOOR.wide / 2, 16, 0, Math.PI), 1.6)), 0, sill + DOOR.tall, 0.046);
  for (const up of [0.24, 0.86]) door(iron, new THREE.BoxGeometry(DOOR.wide - 0.08, 0.035, 0.012), -0.02, sill + up, 0.05);
  door(iron, new THREE.TorusGeometry(0.036, 0.008, 6, 14), 0.17, sill + 0.55, 0.056);
  const arch = DOOR.wide / 2 + 0.07;
  for (let stone = 0; stone < 7; stone += 1) {
    const angle = ((stone + 0.5) / 7) * Math.PI;
    door(granite, tiled(new THREE.BoxGeometry(0.158, 0.165, 0.15), 0.9).rotateZ(angle - Math.PI / 2), Math.cos(angle) * arch, sill + DOOR.tall + Math.sin(angle) * arch, -0.01);
  }
  for (const side of [-1, 1]) {
    for (let stone = 0; stone < 4; stone += 1) {
      // Long and short by turns, as they are bonded into the brick.
      const wide = stone % 2 ? 0.13 : 0.18;
      door(granite, tiled(new THREE.BoxGeometry(wide, DOOR.tall / 4 - 0.012, 0.11), 0.9), side * (DOOR.wide / 2 + wide / 2), sill + ((stone + 0.5) * DOOR.tall) / 4, 0.015);
    }
  }

  for (const y of WINDOWS.y) {
    const window = hang(WINDOWS.x, y);
    window(pane, new THREE.BoxGeometry(0.26, 0.46, 0.07), 0, 0, -0.018);
    window(iron, new THREE.BoxGeometry(0.02, 0.46, 0.014), 0, 0, 0.022);
    window(iron, new THREE.BoxGeometry(0.26, 0.02, 0.014), 0, 0.04, 0.022);
    window(granite, tiled(new THREE.BoxGeometry(0.4, 0.075, 0.14), 0.9), 0, -0.266, 0.01);
    window(granite, tiled(new THREE.BoxGeometry(0.38, 0.095, 0.11), 0.9), 0, 0.276, 0);
    for (const side of [-1, 1]) window(granite, tiled(new THREE.BoxGeometry(0.055, 0.46, 0.09), 0.9), side * 0.155, 0, -0.005);
  }

  for (const part of shapes.into(front)) {
    const material = part.material as THREE.Material;
    material.transparent = true;
    // Half a tower: it shades with the face it shows, having no far side to do it with.
    material.shadowSide = THREE.DoubleSide;
    // Of see-through things the scene asks nothing, so it is asked here: it shades while it stands.
    part.castShadow = part.receiveShadow = true;
  }
  return { front, pane };
}

/** The foot, the gallery, the lamp room and its dome: what is still there with the tower open. */
function makeStays(palette: Palette): { stays: THREE.Group; set(lit: number, crank: number): void } {
  const stays = new THREE.Group();
  stays.name = 'stays';
  const granite = surface('rock', '#88827a', { shine: 0.07, bump: 1.1 });
  const mortar = standard('#35322f', { roughness: 1 });
  const iron = standard('#2b3138', { metalness: 0.6, roughness: 0.46, emissive: '#0b1016' });
  const copper = standard('#a9603a', { metalness: 0.8, roughness: 0.34, emissive: '#3d1a0b', normalMap: relief('plaster', [3, 2]), normalScale: new THREE.Vector2(0.5, 0.5) });
  const fixed = batch();

  // The foot: two courses of blocks breaking joint and a ring of slabs on top, their mortar behind them.
  fixed.add(mortar, new THREE.CylinderGeometry(1.62, 1.62, BASE - 0.012 - (ROCK - 0.14), 36), 0, (BASE - 0.012 + ROCK - 0.14) / 2, 0);
  course(fixed, granite, [ROCK - 0.14, ROCK + 0.19], 1.95, 1.6, 15, 0);
  course(fixed, granite, [ROCK + 0.195, ROCK + 0.41], 1.84, 1.55, 14, 0.21);
  course(fixed, granite, [ROCK + 0.415, BASE - 0.005], 1.77, 1.3, 11, 0.09);
  // A step worn up to the door.
  fixed.add(granite, tiled(new THREE.BoxGeometry(0.86, 0.3, 0.34), 1), DOOR.x, ROCK + 0.05, 2.03);

  // The gallery: a ring of granite, iron brackets under a floor of plate, and its rail.
  fixed.add(granite, tiled(new THREE.CylinderGeometry(1.22, 1.04, 0.16, 36), 1), 0, GALLERY - 0.035, 0);
  fixed.add(iron, new THREE.CylinderGeometry(1.38, 1.38, 0.068, 40), 0, DECK_TOP - 0.034, 0);
  const wedge = new THREE.Shape([new THREE.Vector2(0.96, 0), new THREE.Vector2(1.34, 0), new THREE.Vector2(0.96, -0.34)]);
  const bracket = new THREE.ExtrudeGeometry(wedge, { depth: 0.035, bevelEnabled: false }).translate(0, 0, -0.0175);
  for (let i = 0; i < 14; i += 1) fixed.add(iron, bracket, 0, DECK_TOP - 0.068, 0, [0, ((i + 0.5) / 14) * Math.PI * 2, 0]);
  for (let i = 0; i < RAIL.posts; i += 1) {
    const angle = (i / RAIL.posts) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * RAIL.radius, Math.sin(angle) * RAIL.radius];
    fixed.add(iron, post(0.016, RAIL.top - DECK_TOP), x, (RAIL.top + DECK_TOP) / 2, z);
    fixed.add(iron, new THREE.SphereGeometry(0.03, 6, 5), x, RAIL.top + 0.035, z);
  }
  fixed.add(iron, level(RAIL.radius, 0.028), 0, RAIL.top, 0).add(iron, level(RAIL.radius, 0.012), 0, GALLERY + 0.45, 0);

  // The lamp room: a drum of iron, the bars of its glazing, and the dome.
  fixed.add(iron, new THREE.CylinderGeometry(0.8, 0.82, 0.27, 32, 1, true), 0, GALLERY + 0.245, 0).add(iron, level(0.8, 0.028), 0, GALLERY + 0.38, 0);
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    fixed.add(iron, post(0.018, 0.86), Math.cos(angle) * 0.79, GALLERY + 0.8, Math.sin(angle) * 0.79);
  }
  const profile = [
    [0.96, 0],
    [0.975, 0.035],
    [0.92, 0.075],
    [0.87, 0.21],
    [0.75, 0.4],
    [0.55, 0.55],
    [0.33, 0.645],
    [0.13, 0.685],
    [0, 0.69],
  ] as const;
  fixed.add(copper, new THREE.CylinderGeometry(0.94, 0.88, 0.12, 32), 0, GALLERY + 1.29, 0);
  fixed.add(copper, new THREE.LatheGeometry(profile.map(([out, up]) => new THREE.Vector2(out, up)), 32), 0, GALLERY + 1.35, 0);
  const rib = along(profile.slice(1, -1), 0.014);
  for (let i = 0; i < 12; i += 1) fixed.add(copper, rib, 0, GALLERY + 1.355, 0, [0, (i / 12) * Math.PI * 2, 0]);
  fixed.add(copper, new THREE.CylinderGeometry(0.11, 0.13, 0.15, 16), 0, GALLERY + 2.09, 0);
  fixed.add(copper, new THREE.SphereGeometry(0.14, 16, 10).scale(1, 0.7, 1), 0, GALLERY + 2.21, 0);
  fixed.add(iron, post(0.012, 0.48), 0, GALLERY + 2.52, 0).add(iron, new THREE.SphereGeometry(0.035, 8, 6), 0, GALLERY + 2.77, 0);
  fixed.into(stays);

  const glass = new THREE.MeshStandardMaterial({ color: '#a7cbdc', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.5, depthWrite: false });
  const panes = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.86, 32, 1, true), glass);
  panes.position.y = GALLERY + 0.8;
  stays.add(panes);

  // The lamp on its pedestal and the lens round it, a barrel of glass rings in a brass frame. None of it casts a shadow:
  // it would only shade itself.
  const lamp = new THREE.Group();
  lamp.name = 'lamp';
  lamp.userData.noShadow = true;
  const bulb = standard('#cdd4da', { emissive: palette.lamp, emissiveIntensity: 0.05, roughness: 0.25 });
  const ringed = standard('#cfe8ee', { emissive: palette.lamp, emissiveIntensity: 0.06, roughness: 0.03, metalness: 0.55, transparent: true, opacity: 0.55, depthWrite: false });
  const brass = standard('#c59a4a', { metalness: 0.8, roughness: 0.3, emissive: '#3d2a0a' });
  batch().add(iron, new THREE.CylinderGeometry(0.13, 0.22, 0.34, 16), 0, GALLERY + 0.28, 0).add(bulb, new THREE.SphereGeometry(0.11, 18, 14), 0, LAMP_HEIGHT, 0).into(lamp);
  const lens = new THREE.Group();
  lens.name = 'lens';
  lens.position.y = LAMP_HEIGHT;
  /** How far out the barrel is, `up` from the middle of the lamp. */
  const barrel = (up: number) => 0.36 * Math.sqrt(1 - (up / 0.5) ** 2);
  const turning = batch();
  for (let i = -4; i <= 4; i += 1) turning.add(ringed, level(barrel(i * 0.068), i === 0 ? 0.034 : 0.024, 32), 0, i * 0.068, 0);
  for (const side of [-1, 1]) turning.add(brass, level(barrel(0.315) + 0.008, 0.018, 32), 0, side * 0.315, 0);
  const bar = along(
    [-0.315, -0.16, 0, 0.16, 0.315].map((up) => [barrel(up) + 0.028, up] as const),
    0.011,
  );
  for (let i = 0; i < 4; i += 1) turning.add(brass, bar, 0, 0, 0, [0, ((i + 0.5) / 4) * Math.PI * 2, 0]);
  turning.into(lens);
  lamp.add(lens);
  stays.add(lamp);

  return {
    stays,
    set(lit, crank) {
      bulb.emissiveIntensity = 0.05 + 4 * lit;
      ringed.emissiveIntensity = 0.06 + 0.5 * lit;
      lens.rotation.y = crank * 0.4;
    },
  };
}

export function makeOutside(palette: Palette): Outside {
  const { front, pane } = makeFront();
  const { stays, set } = makeStays(palette);
  return {
    stays,
    front,
    set(lit, crank) {
      set(lit, crank);
      pane.emissiveIntensity = 0.9 * lit;
    },
  };
}
