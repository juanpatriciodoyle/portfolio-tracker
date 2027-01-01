/** The new things on the home shore: the wood in her arms, the oven fed, the tray and what they eat from it. */
import { Group, Mesh, type Object3D, Quaternion, Raycaster, ShaderMaterial, Sprite, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { cameraGoal, distanceOf } from '../../../../lib/sea/camera';
import { CLAY_OVEN, GIFTS } from '../../../../lib/sea/gifts';
import { homeHeight } from '../../../../lib/sea/ground';
import { newPose, type Pose } from '../../../../lib/sea/pose';
import { DANCE_ON } from '../../../../lib/sea/sound';
import { BEACH, newWorld } from '../../../../lib/sea/world';
import { makeGifts } from '../models/gifts';
import { makeHome } from '../models/home';
import { palette } from '../models/materials';
import { makeMeal } from '../models/meal';
import { makePerson } from '../models/person';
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

const colors = palette();
const home = makeHome(colors, new Texture());
const gifts = makeGifts(colors, new Texture());
home.root.add(gifts.ashore);
const father = makePerson('father', colors, colors.tee);
const twinA = makePerson('twin', colors, colors.green);
const twinB = makePerson('twin', colors, colors.amber);
const meal = makeMeal(father, twinA, twinB, home.mother);
const people = { father, twinA, twinB, mother: home.mother };

const set = (change: (pose: Pose) => void = () => undefined) => {
  const pose = newPose();
  change(pose);
  home.set(pose);
  gifts.set(pose);
  father.set(pose.father);
  twinA.set(pose.twinA);
  twinB.set(pose.twinB);
  meal.set(pose);
};

const find = (root: Object3D, name: string): Object3D => {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`Nothing is called ${name}`);
  return found;
};

/** Seen only if it and everything it hangs from is. */
const shown = (part: Object3D): boolean => {
  for (let at: Object3D | null = part; at; at = at.parent) if (!at.visible) return false;
  return true;
};

const within = (part: Object3D, whole: Object3D): boolean => {
  for (let at: Object3D | null = part; at; at = at.parent) if (at === whole) return true;
  return false;
};

const worldOf = (part: Object3D) => part.getWorldPosition(new Vector3());
const upOf = (part: Object3D) => new Vector3(0, 1, 0).applyQuaternion(part.getWorldQuaternion(new Quaternion()));
const held = (who: keyof typeof people) => find(people[who].hands.right, 'saltena');

describe('the wood, the tray and the salteñas', () => {
  it('are nowhere until they are called for', () => {
    set();
    for (const name of ['armful', 'tray']) expect(shown(find(home.mother.root, name))).toBe(false);
    for (const who of ['father', 'twinA', 'twinB', 'mother'] as const) expect(shown(held(who))).toBe(false);
  });

  it('lie across her arms, out in front of her', () => {
    set((pose) => {
      Object.assign(pose.mother, { y: BEACH, lean: -0.06, armL: 0.3, elbowL: 1.45, armR: 0.3, elbowR: 1.45 });
      pose.props.wood = 1;
    });
    const armful = find(home.mother.root, 'armful');
    expect(shown(armful)).toBe(true);
    expect(armful.position.x).toBeGreaterThan(0.15);
    expect(armful.position.z).toBeCloseTo(0, 2);
    expect(armful.position.y).toBeGreaterThan(0.9);
    expect(armful.position.y).toBeLessThan(1.4);
  });

  it('carry on the tray as many salteñas as are on it, level between her hands', () => {
    for (const yaw of [0, -Math.PI / 2]) {
      set((pose) => {
        Object.assign(pose.mother, { x: -4, y: BEACH, yaw, lean: 0.03, armL: 0.35, elbowL: 1.25, armR: 0.35, elbowR: 1.25 });
        pose.props.tray = 1;
        pose.home.tray = 3;
      });
      const tray = find(home.mother.root, 'tray');
      expect(shown(tray)).toBe(true);
      expect(tray.children.filter((part) => part instanceof Group && part.visible)).toHaveLength(3);
      expect(upOf(tray).y).toBeCloseTo(1, 5);
      const between = worldOf(home.mother.hands.left).add(worldOf(home.mother.hands.right)).multiplyScalar(0.5);
      expect(worldOf(tray).distanceTo(between)).toBeLessThan(0.08);
    }
  });

  it('are each held upright in a right hand, bitten down, and gone at last', () => {
    for (const who of ['father', 'twinA', 'twinB', 'mother'] as const) {
      const eating = (left: number) =>
        set((pose) => {
          Object.assign(pose[who], { armR: 1.2, elbowR: 1.4, lean: 0.04 });
          pose.meal[who] = left;
        });
      eating(1);
      expect(shown(held(who))).toBe(true);
      expect(upOf(held(who)).y).toBeCloseTo(1, 5);
      expect(worldOf(held(who)).distanceTo(worldOf(people[who].hands.right))).toBeLessThan(0.06);
      eating(0.5);
      expect(held(who).scale.x).toBeLessThan(held(who).scale.y);
      eating(0);
      expect(shown(held(who))).toBe(false);
    }
  });
});

describe('the clay oven', () => {
  const won = (pose: Pose) => (pose.gifts = GIFTS.map(() => 1));
  /** Its tongues of flame, and its halo and puffs of smoke, that can be seen. */
  const burning = () => {
    const oven = find(gifts.ashore, 'oven');
    let [flames, sprites] = [0, 0];
    oven.traverse((part) => {
      if (!shown(part)) return;
      if (part instanceof Mesh && part.material instanceof ShaderMaterial) flames += 1;
      if (part instanceof Sprite && part.material.opacity > 0) sprites += 1;
    });
    return { flames, sprites };
  };

  it('flares and smokes when fed, once it is won', () => {
    set((pose) => (pose.home.clay = 1));
    expect(shown(find(gifts.ashore, 'oven'))).toBe(false);
    set(won);
    const banked = burning();
    expect(banked).toEqual({ flames: 0, sprites: 1 });
    set((pose) => {
      won(pose);
      pose.home.clay = 1;
      pose.time = 3.1;
    });
    expect(burning().flames).toBeGreaterThan(0);
    expect(burning().sprites).toBeGreaterThan(banked.sprites + 4);
  });

  it('has nothing standing before its mouth, from wherever home is looked at', () => {
    set((pose) => {
      won(pose);
      pose.mother.x = -3;
    });
    home.root.updateMatrixWorld(true);
    const oven = find(gifts.ashore, 'oven');
    const solid: Object3D[] = [];
    home.root.traverse((part) => {
      if (part instanceof Mesh && shown(part)) solid.push(part);
    });
    const floor = homeHeight(CLAY_OVEN.x, CLAY_OVEN.z) + 0.62;
    const views = [
      { width: 1440, height: 900, bottom: 320 },
      { width: 1000, height: 800, bottom: 300 },
    ];
    /** At rest, at the mooring, watching them come ashore, and in the morning. */
    const looks = [
      { playing: false, phase: 'moored', since: 0 },
      { playing: true, phase: 'moored', since: 0 },
      { playing: true, phase: 'ashore', since: 0 },
      { playing: true, phase: 'morning', since: DANCE_ON + 1 },
    ] as const;
    for (const view of views) {
      for (const { playing, phase, since } of looks) {
        const frame = cameraGoal({ ...newWorld(1), phase, since }, view, playing);
        const eye = new Vector3(frame.x, frame.eye, distanceOf(frame, view));
        for (const across of [-0.12, 0, 0.12]) {
          const mouth = new Vector3(CLAY_OVEN.x + across, floor + 0.07, CLAY_OVEN.z + 0.515);
          const [first] = new Raycaster(eye, mouth.sub(eye).normalize()).intersectObjects(solid, false);
          expect(first && within(first.object, oven)).toBe(true);
        }
      }
    }
  });
});
