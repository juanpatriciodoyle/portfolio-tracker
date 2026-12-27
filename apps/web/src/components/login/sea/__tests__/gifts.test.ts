/** What home grows by: each thing there once won, and out of the way of what home is for. */
import { Box3, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Object3D, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GIFTS } from '../../../../lib/sea/gifts';
import { insideHull, sheer, HULL } from '../../../../lib/sea/hull';
import { newPose } from '../../../../lib/sea/pose';
import { BEACH, PLACES } from '../../../../lib/sea/world';
import { makeGifts } from '../models/gifts';
import { DOOR, FLOOR, WINDOW, Z } from '../models/house';
import { palette } from '../models/materials';

vi.mock('../models/materials', async (original) => {
  const actual = await original<typeof import('../models/materials')>();
  const { CanvasTexture } = await import('three');
  // No canvas here to paint on.
  const blank = () => new CanvasTexture({} as HTMLCanvasElement);
  return { ...actual, paint: blank, grain: blank, planks: blank };
});

vi.mock('../models/surfaces', async (original) => {
  const actual = await original<typeof import('../models/surfaces')>();
  const { MeshStandardMaterial } = await import('three');
  // No pictures to fetch.
  return { ...actual, relief: () => null, surface: () => new MeshStandardMaterial() };
});

const make = () => makeGifts(palette(), new Texture());

const posed = (gifts: (index: number) => number, time = 3.2) => {
  const pose = newPose();
  pose.time = time;
  pose.gifts = GIFTS.map((_, index) => gifts(index));
  return pose;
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

/** Every corner of every solid shape that is seen under `root`, where it is in it; `copy` of a shape drawn many times. */
function corners(root: Object3D, each: (point: Vector3, part: Mesh, copy: number) => void): void {
  root.updateMatrixWorld(true);
  const point = new Vector3();
  const instance = new Matrix4();
  root.traverse((part) => {
    if (!(part instanceof Mesh) || !shown(part)) return;
    const position = part.geometry.attributes.position!;
    const copies = part instanceof InstancedMesh ? part.count : 1;
    for (let copy = 0; copy < copies; copy += 1) {
      if (part instanceof InstancedMesh) {
        part.getMatrixAt(copy, instance);
        // Not yet opened: a speck.
        if (instance.getMaxScaleOnAxis() < 0.01) continue;
      }
      for (let i = 0; i < position.count; i += 1) {
        point.fromBufferAttribute(position, i);
        if (part instanceof InstancedMesh) point.applyMatrix4(instance);
        each(point.applyMatrix4(part.matrixWorld), part, copy);
      }
    }
  });
}

const thing = (model: ReturnType<typeof make>, name: (typeof GIFTS)[number]) => find(name === 'fileteado' ? model.aboard : model.ashore, name);

describe('what home grows by', () => {
  it('shows each thing from the trip that wins it, and keeps it', () => {
    const model = make();
    for (let trips = 0; trips <= GIFTS.length; trips += 1) {
      model.set(posed((index) => (index < trips ? 1 : 0)));
      expect(GIFTS.filter((name) => shown(thing(model, name)))).toEqual(GIFTS.slice(0, trips));
    }
  });

  it('brings a thing in from nothing, without a leap', () => {
    const model = make();
    GIFTS.forEach((name, index) => {
      // The last is the young tree grown: it is measured from that, not from nothing.
      const before = name === 'blossom' ? 'sapling' : null;
      /** How big the biggest of its pieces is. */
      const extent = (amount: number) => {
        model.set(posed((i) => (i === index ? amount : before && GIFTS[i] === before ? 1 : 0)));
        const part = name === 'blossom' ? thing(model, 'sapling') : thing(model, name);
        if (!shown(part)) return 0;
        const pieces = new Map<string, Box3>();
        corners(part, (point, mesh, copy) => {
          const key = `${mesh.id}/${copy}`;
          pieces.set(key, (pieces.get(key) ?? new Box3()).expandByPoint(point));
        });
        return Math.max(0, ...[...pieces.values()].map((box) => box.getSize(new Vector3()).length()));
      };
      if (name === 'fileteado') {
        const painted = (find(model.aboard, 'fileteado').children[0] as Mesh).userData.painted as { value: number };
        for (const amount of [0, 0.5, 1]) {
          model.set(posed((i) => (i === index ? amount : 0)));
          expect(painted.value).toBe(amount);
        }
        return;
      }
      const whole = extent(1);
      expect(whole).toBeGreaterThan(0.3);
      let last = extent(0);
      for (let step = 1; step <= 50; step += 1) {
        const now = extent(step / 50);
        expect(Math.abs(now - last)).toBeLessThan(whole * 0.12);
        last = now;
      }
    });
  });

  it('grows the young toborochi into the grown one in flower', () => {
    const model = make();
    const tall = (blossom: number) => {
      model.set(posed((i) => (GIFTS[i] === 'sapling' ? 1 : GIFTS[i] === 'blossom' ? blossom : 0)));
      let top = 0;
      corners(find(model.ashore, 'sapling'), (point) => (top = Math.max(top, point.y)));
      return top;
    };
    const young = tall(0);
    expect(shown(find(model.ashore, 'blossom'))).toBe(false);
    const grown = tall(1);
    expect(shown(find(model.ashore, 'blossom'))).toBe(true);
    expect(grown).toBeGreaterThan(young * 1.6);
    // Below the words over the scene at rest.
    expect(grown).toBeLessThan(4.45);
  });

  it('leaves the door, the steps, the kitchen window, the fire and the washing clear, and keeps behind all who walk', () => {
    const model = make();
    const wall = Z + 0.16;
    /** What must be seen: from and to along and up, and how far towards us it stands. */
    const kept = [
      { name: 'doorway', x: [PLACES.house + DOOR.from, PLACES.house + DOOR.to], y: [FLOOR, DOOR.top], z: wall },
      { name: 'steps', x: [PLACES.house - 0.6, PLACES.house + 0.3], y: [BEACH, FLOOR], z: wall },
      { name: 'window', x: [PLACES.house + WINDOW.from, PLACES.house + WINDOW.to], y: [WINDOW.sill, WINDOW.lintel], z: wall },
      { name: 'fire', x: [PLACES.fire - 0.6, PLACES.fire + 0.6], y: [BEACH, 2.15], z: -0.45 },
      { name: 'washing', x: [PLACES.line - 0.95, PLACES.line + 1.35], y: [1, 2.1], z: -0.5 },
    ] as const;
    const inTheWay = new Set<string>();
    let nearest = -Infinity;
    // Through a swing of all that sways.
    for (let time = 0; time < 12; time += 0.4) {
      model.set(posed(() => 1, time));
      corners(model.ashore, (point, part) => {
        nearest = Math.max(nearest, point.z);
        for (const clear of kept) {
          if (point.z <= clear.z || point.x < clear.x[0] || point.x > clear.x[1] || point.y < clear.y[0] || point.y > clear.y[1]) continue;
          let owner: Object3D = part;
          while (owner.parent !== model.ashore) owner = owner.parent!;
          inTheWay.add(`${owner.name} before the ${clear.name}`);
        }
      });
    }
    expect([...inTheWay]).toEqual([]);
    // She walks at z = -0.1 and they sit nearer still.
    expect(nearest).toBeLessThan(-0.1);
  });

  it('paints the boat on the outside of its planks, below the gunwale and clear of the water', () => {
    const model = make();
    model.set(posed(() => 1));
    const wrong: string[] = [];
    const sides = new Set<number>();
    corners(model.aboard, ({ x, y, z }) => {
      sides.add(Math.sign(z));
      if (insideHull(x, y, z) || y > sheer(x / HULL.half) - 0.03 || y < 0.02) wrong.push(`${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`);
    });
    expect(wrong).toEqual([]);
    expect([...sides].sort()).toEqual([-1, 1]);
  });

  it('casts shadows from what is solid, but not from the paint on the hull', () => {
    const model = make();
    const planks = find(model.aboard, 'fileteado').children[0] as Mesh;
    expect([planks.castShadow, planks.receiveShadow]).toEqual([false, true]);
    let cast = 0;
    model.ashore.traverse((part) => {
      if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) cast += part.castShadow ? 1 : 0;
    });
    expect(cast).toBeGreaterThan(8);
  });
});
