/** The house, the shore and the winter hats: what can be checked of them without a screen. */
import { Mesh, Object3D, Raycaster, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ROCK_SOLE } from '../../../../lib/sea/ground';
import { HOUSE_FLOOR } from '../../../../lib/sea/mother';
import { newPose, type Pose } from '../../../../lib/sea/pose';
import { DECK, PLACES } from '../../../../lib/sea/world';
import { makeHome } from '../models/home';
import { DOOR, WINDOW, Z } from '../models/house';
import { makeIce } from '../models/ice';
import { palette } from '../models/materials';
import type { PersonModel } from '../models/person';
import { makeSeaBed } from '../models/seabed';
import { rockShape } from '../models/stone';
import { worn } from '../models/timber';
import './openClay';

vi.mock('../models/materials', async (original) => {
  const actual = await original<typeof import('../models/materials')>();
  const { CanvasTexture } = await import('three');
  // No canvas here to paint on.
  const blank = () => new CanvasTexture({} as HTMLCanvasElement);
  return { ...actual, paint: blank, grain: blank, planks: blank };
});

vi.mock('../models/surfaces', async (original) => {
  const actual = await original<typeof import('../models/surfaces')>();
  const { MeshStandardMaterial, Texture } = await import('three');
  // No pictures to fetch.
  const surface: typeof actual.surface = (_name, tint, laid = {}) => {
    const options = { ...laid };
    delete options.repeat;
    delete options.bump;
    delete options.shine;
    return new MeshStandardMaterial({ color: tint, ...options });
  };
  return { ...actual, surface, relief: () => new Texture() };
});

/** Every place and every corner of every shape under `root` is a number. */
function expectSound(root: Object3D): void {
  const bad: string[] = [];
  root.updateMatrixWorld(true);
  root.traverse((part) => {
    if (!part.matrixWorld.elements.every(Number.isFinite)) bad.push(`${part.name || part.type}: its place`);
    for (const [name, attribute] of Object.entries((part as Mesh).geometry?.attributes ?? {})) {
      if (!Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite)) bad.push(`${part.name || part.type}: ${name}`);
    }
  });
  expect(bad).toEqual([]);
}

/** What a straight line first meets of the solid things under `root`. */
function firstMet(root: Object3D, from: Vector3, toward: Vector3): Vector3 {
  const solid: Object3D[] = [];
  root.updateMatrixWorld(true);
  root.traverse((part) => {
    if ((part as Mesh).isMesh) solid.push(part);
  });
  return new Raycaster(from, toward).intersectObjects(solid, false)[0]!.point;
}

describe('the house', () => {
  const home = makeHome(palette(), new Texture());
  const set = (change: (pose: Pose) => void) => {
    const pose = newPose();
    change(pose);
    home.set(pose);
  };
  const ahead = new Vector3(0, 0, -1);
  const down = new Vector3(0, -1, 0);
  const floor = HOUSE_FLOOR - 0.05;
  /** A line from in front, through a point of the front wall. */
  const through = (x: number, y: number) => firstMet(home.root, new Vector3(PLACES.house + x, y, 4), ahead);
  /** The front wall's back. */
  const inside = Z + 0.1;

  it('is built of numbers, with everything in its tree for the stage to sink', () => {
    set(() => undefined);
    expectSound(home.root);
  });

  it('keeps the porch and the jetty at the heights they are walked on', () => {
    set(() => undefined);
    for (const x of [-1.9, -1.0, 0.9, 1.9]) {
      expect(firstMet(home.root, new Vector3(PLACES.house + x + 0.05, 2, Z + 0.9), down).y).toBeCloseTo(HOUSE_FLOOR, 1);
    }
    expect(Math.abs(firstMet(home.root, new Vector3(1.05, 1.5, 0.2), down).y - DECK)).toBeLessThan(0.02);
  });

  it('has a doorway she can walk through once the door has swung', () => {
    // On a board: between two of them there is a gap.
    const middle = (DOOR.from + DOOR.to) / 2 + 0.07;
    set(() => undefined);
    expect(through(middle, floor + 0.9).z).toBeGreaterThan(inside);
    set((pose) => (pose.home.door = 1));
    expect(through(middle, floor + 0.9).z).toBeLessThan(inside);
  });

  it('shows the kitchen only while its shutters are open', () => {
    const x = (WINDOW.from + WINDOW.to) / 2 - 0.12;
    const y = (WINDOW.sill + WINDOW.lintel) / 2;
    set(() => undefined);
    expect(through(x, y).z).toBeGreaterThan(inside);
    set((pose) => (pose.home.hatch = 1));
    expect(through(x, y).z).toBeLessThan(inside);
  });

  it('serves the coffee and the cuñapés together, and only when brewed', () => {
    for (const amount of [0, 1]) {
      set((pose) => (pose.home.pot = amount));
      for (const name of ['coffee', 'cunapes']) expect(home.root.getObjectByName(name)!.visible).toBe(amount === 1);
    }
  });
});

describe('the sea bed', () => {
  it('is built of numbers', () => {
    const bed = makeSeaBed();
    bed.set(newPose());
    expectSound(bed.root);
  });
});

describe('the stones', () => {
  it('never have a sole higher than the ground they are bedded into allows for', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const geometry = rockShape(0.5, seed * 17, 3);
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.min.y).toBeLessThanOrEqual(-0.5 * ROCK_SOLE);
    }
  });
});

describe('a worn board', () => {
  it('turns every face and chamfer outwards, and stays within its size', () => {
    let state = 0;
    const geometry = worn([0.2, 1, 0.05], () => (state = (state + 0.37) % 1), 0.01, 0.004);
    const { position, normal } = geometry.attributes;
    expect(position!.count).toBe(44 * 3);
    for (let i = 0; i < position!.count; i += 1) {
      const at = new Vector3().fromBufferAttribute(position!, i);
      expect(at.dot(new Vector3().fromBufferAttribute(normal!, i))).toBeGreaterThan(0);
      expect(Math.abs(at.x)).toBeLessThanOrEqual(0.104);
      expect(Math.abs(at.y)).toBeLessThanOrEqual(0.504);
      expect(Math.abs(at.z)).toBeLessThanOrEqual(0.029);
    }
  });
});

describe('the wool hats', () => {
  it('are worn with the cold, and are gone without it', () => {
    const wearer = () => ({ head: new Object3D(), headSize: 0.12, shins: { left: new Object3D(), right: new Object3D() }, shin: 0.3 }) as unknown as PersonModel;
    const people = [wearer(), wearer(), wearer(), wearer()] as const;
    const ice = makeIce(...people);
    const hats = () => people.map((who) => who.head.children[0]!);
    const pose = newPose();
    ice.set(pose);
    expect(hats().map((hat) => hat.visible)).toEqual([false, false, false, false]);
    pose.gear.hats = 1;
    pose.props.shawl = 1;
    ice.set(pose);
    expect(hats().map((hat) => hat.visible)).toEqual([true, true, true, true]);
    for (const hat of hats()) expectSound(hat);
  });
});
