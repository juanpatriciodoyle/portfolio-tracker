/**
 * The panel before the father on each floor and the puzzle mounted on it: louvred shutters of wood over slots of light, a
 * train of brass gears from the twins' wheel to the lamp's clock, or candles of wax on brass. All of it comes from the
 * picture alone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cameFrom } from '../../../../lib/sea/locks/candles';
import { SHUTTERS } from '../../../../lib/sea/locks/shutters';
import { clamp, lerp, smooth } from '../../../../lib/sea/math';
import type { Pose } from '../../../../lib/sea/pose';
import { CANDLE, candleSpot, GEAR, PANEL, panelY, PEGS, readGears, SHUTTER, shutterX, TOWER } from '../../../../lib/sea/tower';
import { cog } from './clockwork';
import { batch, flameMaterial, flameShape, stretched } from './masonry';
import { box, cylinder, glowSprite, mesh, standard, type Palette } from './materials';
import { relief, surface, tiled } from './surfaces';

/** The panel's face stands out from the wall behind it by this. */
const FACE = 0.04;
/** The boards the panel is made of, and the slats of each leaf of a shutter. */
const BOARDS = 5;
const SLATS = 4;
/** Brass that is still, brass that turns, and the flush of a gear that jams: its colour, then its own light. */
const METAL = {
  still: { colour: new THREE.Color('#a58a52'), light: new THREE.Color('#453512') },
  turning: { colour: new THREE.Color('#dcae54'), light: new THREE.Color('#5e4312') },
  jammed: new THREE.Color('#70210f'),
};
/** The fuse that shows the flame's way runs at the foot of the candles, this far under the middle of each. */
const FUSE = { low: 0.066, width: 0.018 } as const;
/** The foot of a candle's wax, from the middle of its place. */
const FOOT = -0.062;
/** How much of a glimmer a piece shows: none for the steady light of a chosen one, all as it swells. */
const glimmer = (glow: number): number => smooth(0.56, 0.9, glow);

export interface LocksModel {
  root: THREE.Group;
  set(pose: Pose): void;
}

/** A light that adds to what is behind it. */
export const additive = (color: THREE.ColorRepresentation, opacity = 0): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

/** A leaf of a shutter, one metre tall to be drawn down to size: two stiles and the louvres between them. */
function leafShape(wide: number): THREE.BufferGeometry {
  const slats = Array.from({ length: SLATS }, (_, slat) => new THREE.BoxGeometry(wide - 0.022, 0.8 / SLATS, 0.014).rotateX(-0.42).translate(0, (slat + 0.5) / SLATS - 0.5, 0.026));
  const stiles = [-1, 1].map((side) => new THREE.BoxGeometry(0.012, 1, 0.026).translate(side * (wide / 2 - 0.006), 0, 0.022));
  return mergeGeometries([new THREE.BoxGeometry(wide, 1, 0.012).translate(0, 0, 0.012), ...slats, ...stiles]);
}

/** A candle burnt down to `tall`, its lip uneven and its wax run down one side. */
function waxShape(tall: number, piece: number): THREE.BufferGeometry {
  const profile = [
    [0, 0],
    [0.029, 0],
    [0.027, tall - 0.007],
    [0.0262, tall - 0.001],
    [0.021, tall + 0.002],
    [0.011, tall - 0.004],
    [0, tall - 0.005],
  ] as const;
  const drips = [0, 1, 2].map((drip) => {
    const [angle, run] = [piece * 2.3 + drip * 2.1, 0.008 + ((piece * 5 + drip * 3) % 4) * 0.006];
    return new THREE.SphereGeometry(0.0058, 6, 6).scale(1, run / 0.0116, 1).translate(Math.sin(angle) * 0.0262, tall - run / 2, Math.cos(angle) * 0.0262);
  });
  return mergeGeometries([new THREE.LatheGeometry(profile.map(([out, up]) => new THREE.Vector2(out, up)), 16), ...drips]);
}

export function makeLocks(palette: Palette, halo: THREE.Texture): LocksModel {
  const root = new THREE.Group();
  root.position.z = PANEL.z - TOWER.z;
  const faded: { material: THREE.Material & { opacity: number }; full: number }[] = [];
  /** A material of the panel: it comes and goes with it. */
  const own = <T extends THREE.Material & { opacity: number }>(material: T, full = 1): T => {
    material.transparent = true;
    faded.push({ material, full });
    return material;
  };
  const wood = own(surface('wood', '#4f3823', { shine: 0.14, roughness: 0.8 }));
  const oak = own(surface('wood', '#7a5535', { shine: 0.17, roughness: 0.62, bump: 0.6 }));
  // Brushed: the faintest unevenness, the same on every piece of brass.
  const brushed = relief('plaster', [8, 8]);
  const brassed = { metalness: 0.75, roughness: 0.3, normalMap: brushed, normalScale: new THREE.Vector2(0.35, 0.35) };
  const brass = own(standard('#c8a256', { ...brassed, emissive: '#4c3812', emissiveIntensity: 0.7 }));
  const iron = own(standard('#2b3138', { metalness: 0.6, roughness: 0.5 }));
  const glowing = (size = 1) => {
    const sprite = glowSprite(halo, palette.warm, size);
    sprite.renderOrder = 4;
    return sprite;
  };
  /** A round peg or boss pointing out of the panel. */
  const boss = (radius: number, deep: number, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const out = cylinder(radius, radius, deep, material, x, y, z, 14);
    out.rotation.x = Math.PI / 2;
    return out;
  };
  const frame = (width: number, height: number, thick: number, material: THREE.Material, x: number, y: number, z: number) => {
    const out = new THREE.Group();
    out.position.set(x, y, z);
    const bars = batch();
    for (const side of [-1, 1]) {
      bars.add(material, new THREE.BoxGeometry(width + thick, thick, thick), 0, (side * height) / 2, 0);
      bars.add(material, new THREE.BoxGeometry(thick, height, thick), (side * width) / 2, 0, 0);
    }
    bars.into(out);
    return out;
  };
  /** A bright hoop round the chosen gear or the flame, of radius 1 until it is sized. */
  const hoop = (thick: number) => {
    const material = additive(palette.lamp);
    const out = mesh(new THREE.TorusGeometry(1, thick, 6, 48), material);
    out.renderOrder = 7;
    return { out, material };
  };
  const board = batch();
  const plank = PANEL.size / BOARDS;
  for (let i = 0; i < BOARDS; i += 1) {
    // Grain running up, each board cut from somewhere else in the log.
    const cut = tiled(new THREE.BoxGeometry(PANEL.size, plank - 0.005, 0.04), 0.8);
    board.add(wood, stretched(cut, 1, 1, i * 0.37), (i + 0.5) * plank - PANEL.size / 2, 0, 0, [0, 0, Math.PI / 2]);
  }
  const rim = batch();
  for (const side of [-1, 1]) {
    rim.add(brass, new THREE.BoxGeometry(PANEL.size + 0.05, 0.05, 0.05), 0, (side * PANEL.size) / 2, FACE - 0.02);
    rim.add(brass, new THREE.BoxGeometry(0.05, PANEL.size, 0.05), (side * PANEL.size) / 2, 0, FACE - 0.02);
    for (const up of [-1, 0, 1]) rim.add(brass, new THREE.SphereGeometry(0.019, 10, 8).scale(1, 1, 0.6), (side * PANEL.size) / 2, (up * PANEL.size) / 2, FACE + 0.006);
    rim.add(brass, new THREE.SphereGeometry(0.019, 10, 8).scale(1, 1, 0.6), 0, (side * PANEL.size) / 2, FACE + 0.006);
  }
  board.into(root);
  rim.into(root);

  // ---------- Shutters over five slots, and the lamp that blinks above them ----------
  const shutters = new THREE.Group();
  const behind = own(new THREE.MeshBasicMaterial({ color: '#ffcb7d' }));
  const leafWide = SHUTTER.width - 0.015;
  const louvred = leafShape(leafWide);
  const slots = Array.from({ length: SHUTTERS }, (_, piece) => {
    const slot = new THREE.Group();
    slot.name = `shutter${piece}`;
    slot.position.set(shutterX(piece), SHUTTER.y, FACE);
    const light = mesh(new THREE.PlaneGeometry(SHUTTER.width - 0.03, SHUTTER.height - 0.02), behind);
    // Each leaf with a strip of brass along the edge that meets the light.
    const leaves = [1, -1].map((side) => ({ side, leaf: mesh(louvred, oak), lip: box(leafWide, 0.011, 0.018, brass, 0, 0, 0.034) }));
    // A bright line round it while it is chosen.
    const chosen = additive(palette.lamp);
    const marker = frame(SHUTTER.width + 0.05, SHUTTER.height + 0.05, 0.018, chosen, 0, 0, 0.05);
    // On each bar, not on their group, which would draw it over the water.
    for (const part of marker.children) part.renderOrder = 7;
    slot.add(light, frame(SHUTTER.width, SHUTTER.height, 0.022, brass, 0, 0, 0.02), ...leaves.flatMap(({ leaf, lip }) => [leaf, lip]), marker);
    shutters.add(slot);
    return { leaves, chosen };
  });
  const blinker = own(standard('#d9cdb2', { emissive: palette.lamp, emissiveIntensity: 0.1, roughness: 0.3 }));
  const beacon = glowing();
  beacon.position.set(0, SHUTTER.lamp, FACE + 0.14);
  shutters.add(mesh(new THREE.SphereGeometry(0.075, 18, 14), blinker, 0, SHUTTER.lamp, FACE + 0.06), beacon);
  batch()
    .add(brass, new THREE.CylinderGeometry(0.05, 0.092, 0.035, 18), 0, SHUTTER.lamp + 0.088, FACE + 0.06)
    .add(brass, new THREE.SphereGeometry(0.018, 10, 8), 0, SHUTTER.lamp + 0.115, FACE + 0.06)
    .add(brass, new THREE.CylinderGeometry(0.062, 0.084, 0.05, 18), 0, SHUTTER.lamp - 0.09, FACE + 0.06)
    .into(shutters);

  // ---------- Gears, from the wheel the twins crank to the clock of the lamp ----------
  const gears = new THREE.Group();
  const cogs = GEAR.radius.map(cog);
  /** A wheel that pales and warms as it turns, each with its own metal. */
  const wheel = (geometry: THREE.BufferGeometry) => {
    const material = own(standard(METAL.still.colour, { ...brassed, emissive: METAL.still.light }));
    return { out: mesh(geometry, material), material };
  };
  const shade = (material: THREE.MeshStandardMaterial, turning: number, jam: number) => {
    material.color.lerpColors(METAL.still.colour, METAL.turning.colour, turning);
    material.emissive.lerpColors(METAL.still.light, METAL.turning.light, turning).lerp(METAL.jammed, jam);
  };
  const pegs = Array.from({ length: PEGS }, (_, peg) => {
    const at = new THREE.Group();
    const gear = wheel(cogs[0]!);
    const ring = hoop(0.045);
    at.name = `peg${peg}`;
    at.add(gear.out, boss(0.017, 0.055, iron, 0, 0, 0.02), boss(0.009, 0.012, brass, 0, 0, 0.052), ring.out);
    gears.add(at);
    return { at, gear, ring };
  });
  const drive = new THREE.Group();
  const driver = wheel(cog(GEAR.drive));
  shade(driver.material, 1, 0);
  // The crank, and the shaft the twins turn it by from below.
  drive.add(driver.out, box(0.085, 0.022, 0.016, iron, 0.036, 0, 0.038), boss(0.018, 0.07, brass, 0.072, 0, 0.06), boss(0.022, 0.06, iron, 0, 0, 0.02));
  const shaft = cylinder(0.014, 0.014, 1, iron, 0, 0, FACE + 0.006, 8);
  gears.add(shaft, drive);
  const clock = new THREE.Group();
  const driven = wheel(cog(GEAR.clock));
  const dial = own(standard('#e9e1cc', { emissive: '#6e6247', emissiveIntensity: 0.5, roughness: 0.5 }));
  const face = mesh(new THREE.CircleGeometry(0.074, 32), dial, 0, 0, 0.033);
  const marks = batch();
  for (let hour = 0; hour < 12; hour += 1) {
    const angle = (hour * Math.PI) / 6;
    marks.add(iron, new THREE.BoxGeometry(0.006, hour % 3 ? 0.01 : 0.018, 0.002), Math.sin(angle) * 0.06, Math.cos(angle) * 0.06, 0.035, [0, 0, -angle]);
  }
  marks.into(clock);
  const hand = (width: number, length: number, z: number) => mesh(new THREE.BoxGeometry(width, length, 0.003).translate(0, length / 2 - 0.008, 0), iron, 0, 0, z);
  const [hours, minutes] = [hand(0.01, 0.043, 0.038), hand(0.007, 0.064, 0.042)];
  clock.add(driven.out, face, mesh(new THREE.TorusGeometry(0.074, 0.007, 8, 32), brass, 0, 0, 0.034), hours, minutes, boss(0.008, 0.012, brass, 0, 0, 0.047));
  gears.add(clock);

  // ---------- Candles, and the fuse of light that follows the flame ----------
  const candles = new THREE.Group();
  const wick = own(standard('#1c140d'));
  const fire = own(flameMaterial('#ffd27a'));
  const fuse = own(new THREE.MeshBasicMaterial({ color: '#ffa347', fog: false }), 0.95);
  const drop = flameShape();
  // A saucer of brass with a turned-up lip.
  const dish = new THREE.LatheGeometry(
    [
      [0, -0.009],
      [0.04, -0.009],
      [0.046, -0.004],
      [0.056, 0.005],
      [0.056, 0.009],
      [0.049, 0.008],
      [0.041, 0.002],
      [0, 0.002],
    ].map(([out, up]) => new THREE.Vector2(out, up)),
    20,
  );
  const stands = Array.from({ length: CANDLE.across ** 2 }, (_, piece) => {
    const at = new THREE.Group();
    at.name = `candle${piece}`;
    // Not all burnt down alike.
    const tall = 0.06 + ((piece * 7) % 5) * 0.006;
    const top = FOOT + tall;
    const wax = own(standard('#efe3c4', { roughness: 0.55, emissive: '#5a4628', emissiveIntensity: 0.6 }));
    const flame = mesh(drop, fire, 0, top + 0.008, 0);
    const shine = glowing(0.21);
    shine.position.set(0, top + 0.034, 0.03);
    // What glimmers on the candle to go to next.
    const hint = glowing(0.32);
    hint.position.set(0, -0.01, -0.02);
    at.add(mesh(dish, brass, 0, FOOT - 0.009, 0), mesh(waxShape(tall, piece), wax, 0, FOOT, 0), cylinder(0.0035, 0.0035, 0.014, wick, 0, top + 0.007, 0, 5), flame, shine, hint);
    candles.add(at);
    const trail = mesh(new THREE.BoxGeometry(1, 1, 0.006), fuse);
    candles.add(trail);
    return { at, wax, flame, shine, hint, trail };
  });
  const carried = hoop(0.055);
  carried.out.scale.setScalar(0.103);
  candles.add(carried.out);
  root.add(shutters, gears, candles);

  const setShutters = ({ tower }: Pose) => {
    slots.forEach(({ leaves, chosen }, piece) => {
      // Long leaves a tall slot of light, short a square of it.
      const gap = lerp(0.085, SHUTTER.height - 0.07, tower.pieces[piece]!);
      const tall = (SHUTTER.height - gap) / 2;
      for (const { side, leaf, lip } of leaves) {
        leaf.scale.y = tall;
        leaf.position.y = side * (gap / 2 + tall / 2);
        lip.position.y = side * (gap / 2 + 0.0055);
      }
      chosen.opacity = Math.min(1, 1.6 * tower.glow[piece]!) * tower.shown;
    });
    blinker.emissiveIntensity = 0.1 + 3.6 * tower.lamp;
    beacon.scale.setScalar(0.25 + 0.45 * tower.lamp);
    beacon.material.opacity = tower.lamp * tower.shown;
  };

  /** The pitch radius of a gear between two sizes. */
  const radiusAt = (size: number) => lerp(GEAR.radius[Math.floor(size)]!, GEAR.radius[Math.ceil(size)]!, size % 1);
  const setGears = ({ tower, island }: Pose) => {
    const train = readGears(tower.layout);
    const radii = pegs.map((_, peg) => radiusAt(clamp(tower.pieces[peg]!, 0, GEAR.radius.length - 1)));
    pegs.forEach(({ at, gear, ring }, peg) => {
      const spot = train.pegs[peg]!;
      const radius = radii[peg]!;
      const nearest = Math.round(clamp(tower.pieces[peg]!, 0, GEAR.radius.length - 1));
      gear.out.geometry = cogs[nearest]!;
      gear.out.scale.set(radius / GEAR.radius[nearest]!, radius / GEAR.radius[nearest]!, 1);
      // Too big for its place, it cannot seat: it stands proud, tipped and flushed. Only where the turning stops: further
      // along, a gear that crowds a wrong one may be right.
      const before = peg === 0 ? { spot: train.drive, radius: GEAR.drive } : { spot: train.pegs[peg - 1]!, radius: radii[peg - 1]! };
      const over = before.radius + radius - Math.hypot(before.spot.x - spot.x, before.spot.y - spot.y);
      const stops = (1 - tower.working[peg]!) * (peg === 0 ? 1 : tower.working[peg - 1]!);
      const jam = clamp(over / (GEAR.radius[1] - GEAR.radius[0]), 0, 1) * stops;
      // Each a hair further out than the last, so that two that cross never flicker.
      at.position.set(spot.x, spot.y, FACE + 0.012 + peg * 0.0015 + jam * 0.028);
      // Meshed wheels turn against each other, the smaller the faster.
      gear.out.rotation.set(jam * 0.4, 0, ((peg % 2 ? 1 : -1) * tower.turns[peg]! * GEAR.drive) / train.fit[peg]!);
      shade(gear.material, tower.working[peg]!, jam);
      // Round the chosen gear; round the one that glimmers it breathes in and out as well.
      ring.out.scale.setScalar(radius + GEAR.tooth + 0.016 + 0.028 * glimmer(tower.glow[peg]!));
      ring.material.opacity = Math.min(1, 1.6 * tower.glow[peg]!) * tower.shown;
    });
    drive.position.set(train.drive.x, train.drive.y, FACE + 0.011);
    drive.rotation.z = island.crank * 2;
    const below = train.drive.y + PANEL.size / 2;
    shaft.scale.y = below;
    shaft.position.set(train.drive.x, train.drive.y - below / 2, FACE + 0.006);
    clock.position.set(train.clock.x, train.clock.y, FACE + 0.022);
    const turned = (tower.turns[PEGS - 1]! * GEAR.drive) / GEAR.clock;
    driven.out.rotation.z = PEGS % 2 ? turned : -turned;
    const running = tower.working[PEGS - 1]!;
    shade(driven.material, running, 0);
    dial.emissiveIntensity = 0.5 + 1.3 * running;
    hours.rotation.z = Math.PI / 3 - turned / 12;
    minutes.rotation.z = -Math.PI / 3 - turned;
  };

  const setCandles = ({ tower, time }: Pose) => {
    const count = Math.round(tower.layout[0]!);
    const places = Array.from({ length: count }, (_, piece) => Math.round(tower.layout[piece + 1]!));
    stands.forEach(({ at, wax, flame, shine, hint, trail }, piece) => {
      at.visible = piece < count;
      trail.visible = false;
      if (piece >= count) return;
      const place = places[piece]!;
      const spot = candleSpot(place);
      at.position.set(spot.x, spot.y, FACE + 0.06);
      const alight = tower.working[piece]!;
      // The flame he carries stands taller where it is now.
      const here = 1 - smooth(0, CANDLE.cell, Math.hypot(tower.focus.x - spot.x, tower.focus.y - spot.y));
      const flicker = Math.sin(time * 13 + piece * 1.7) * 0.07 + Math.sin(time * 29 + piece * 4.1) * 0.05;
      const size = alight * (1 + 0.35 * here);
      flame.visible = alight > 0.01;
      flame.scale.set(size * (1 - flicker * 0.5), size * (1 + flicker), size);
      shine.material.opacity = 0.75 * alight * (1 + flicker) * tower.shown;
      wax.emissiveIntensity = 0.6 + 0.9 * alight;
      // The hoop round the flame marks where he is, so only a glimmer shows on a candle.
      hint.material.opacity = glimmer(tower.glow[piece]!) * tower.shown;
      // The fuse runs from the candle the flame came from, once it is well alight.
      const source = alight > 0.85 ? cameFrom(place, tower.pieces[piece]!) : null;
      const from = source === null ? -1 : places.indexOf(source);
      if (from < 0 || tower.working[from]! < 0.5) return;
      const [back, run] = [candleSpot(source!), smooth(0.85, 1, alight)];
      const [dx, dy] = [(spot.x - back.x) * run, (spot.y - back.y) * run];
      trail.visible = run > 0;
      trail.position.set(back.x + dx / 2, back.y + dy / 2 - FUSE.low, FACE + 0.006);
      trail.rotation.z = Math.atan2(dy, dx);
      trail.scale.set(Math.hypot(dx, dy) + FUSE.width, FUSE.width, 1);
    });
    carried.out.position.set(tower.focus.x, tower.focus.y - 0.01, FACE + 0.016);
    carried.material.opacity = 0.7 * tower.shown;
  };

  return {
    root,
    set(pose) {
      const { tower } = pose;
      root.visible = tower.shown > 0.01 && tower.kind > 0;
      if (!root.visible) return;
      root.position.y = panelY(tower.floor);
      root.scale.setScalar(lerp(0.9, 1, tower.shown));
      for (const { material, full } of faded) material.opacity = full * tower.shown;
      shutters.visible = tower.kind === 1;
      gears.visible = tower.kind === 2;
      candles.visible = tower.kind === 3;
      if (tower.kind === 1) setShutters(pose);
      if (tower.kind === 2) setGears(pose);
      if (tower.kind === 3) setCandles(pose);
    },
  };
}
