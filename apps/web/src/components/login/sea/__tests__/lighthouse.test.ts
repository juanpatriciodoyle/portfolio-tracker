/** The lighthouse, its puzzles and its island: what can be checked of them without a screen. */
import { Box3, Color, type Group, type Light, type Material, Mesh, MeshStandardMaterial, type Object3D, Raycaster, ShaderLib, Texture, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ROCK_SOLE } from '../../../../lib/sea/ground';
import { layoutOf, newLock, piecesOf, settingOf } from '../../../../lib/sea/locks/lock';
import { lerp } from '../../../../lib/sea/math';
import { newPose, type Pose } from '../../../../lib/sea/pose';
import { floorY, FLOORS, PANEL, panelY, pieceAt, STAIR, stairAt, STEPS, TOWER, towerRadius } from '../../../../lib/sea/tower';
import { PLACES } from '../../../../lib/sea/world';
import { CLOCK } from '../models/clockwork';
import { makeIsland } from '../models/island';
import { dimmed, painted } from '../models/masonry';
import { caustics, dice, palette, solid } from '../models/materials';
import { crag } from '../models/rocks';

vi.mock('../models/surfaces', async (original) => {
  const actual = await original<typeof import('../models/surfaces')>();
  const { FrontSide, MeshStandardMaterial, Texture } = await import('three');
  // No pictures to fetch here.
  return {
    ...actual,
    surface: (_name: string, tint: string, { side = FrontSide, vertexColors = false } = {}) => new MeshStandardMaterial({ color: tint, side, vertexColors }),
    relief: () => new Texture(),
  };
});

/** The island as the stage takes it: built, its shadows settled, and posed. */
function island() {
  const model = makeIsland(palette(), new Texture());
  solid(model.root);
  const set = (change: (pose: Pose) => void = () => {}) => {
    const pose = newPose();
    change(pose);
    model.set(pose);
    model.root.updateMatrixWorld(true);
  };
  set();
  return { root: model.root, set };
}

const find = (root: Object3D, name: string): Object3D => {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`Nothing is called ${name}`);
  return found;
};

const meshes = (root: Object3D): Mesh[] => {
  const found: Mesh[] = [];
  root.traverse((part) => {
    if (part instanceof Mesh) found.push(part);
  });
  return found;
};

const material = (part: Mesh): MeshStandardMaterial => part.material as MeshStandardMaterial;

/** How far the furthest point of `root` stands outside the tower's wall: negative while all of it is inside. */
function beyondWall(root: Object3D): number {
  let furthest = -Infinity;
  const at = new Vector3();
  for (const part of meshes(root)) {
    const position = part.geometry.attributes.position!;
    for (let i = 0; i < position.count; i += 1) {
      at.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      furthest = Math.max(furthest, Math.hypot(at.x - PLACES.lighthouse, at.z - TOWER.z) - towerRadius(at.y));
    }
  }
  return furthest;
}

/** The tower open, with the lock of a floor before him. */
const atLock = (floor: number) => {
  const lock = newLock(floor, dice(40 + floor));
  const change = (pose: Pose) => {
    Object.assign(pose.tower, { cut: 1, shown: 1, floor, flame: 1, beam: floor, kind: floor + 1 });
    pose.tower.layout = layoutOf(lock);
    for (let piece = 0; piece < piecesOf(lock); piece += 1) pose.tower.pieces[piece] = settingOf(lock, piece, 0);
  };
  return { lock, change };
};

describe('the lighthouse', () => {
  it('is made of numbers in every state it is shown in', () => {
    const model = island();
    const states = [
      () => {},
      ...[0, 1, 2].map((floor) => atLock(floor).change),
      (pose: Pose) => {
        Object.assign(pose.island, { lit: 1, glow: 1, beam: 120, crank: 300, z: -40 });
        Object.assign(pose.tower, { cut: 0.5, beam: 3, flame: 1 });
        Object.assign(pose.tower.lantern, { x: PLACES.lighthouse, y: 4, z: -1.6, shown: 1 });
      },
    ];
    for (const state of states) {
      model.set(state);
      for (const part of meshes(model.root)) {
        expect(part.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        for (const attribute of Object.values(part.geometry.attributes)) expect(Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('opens: the front fades and stops shading the inside, which shows only then', () => {
    const model = island();
    const [front, inside] = [find(model.root, 'front'), find(model.root, 'inside')];
    const walls = meshes(front);
    expect(walls.length).toBeGreaterThan(0);
    for (const [cut, casting] of [[0, true], [0.3, true], [0.8, false], [1, false]] as const) {
      model.set((pose) => (pose.tower.cut = cut));
      for (const part of walls) {
        expect(material(part).opacity).toBeCloseTo(1 - cut);
        expect(part.castShadow).toBe(casting);
      }
      expect(front.visible).toBe(cut < 0.99);
      expect(inside.visible).toBe(cut > 0.01);
    }
  });

  it('never adds, hides or takes away a light, and shades nothing with its lamp', () => {
    const model = island();
    const lights = () => {
      const found: boolean[] = [];
      model.root.traverse((part) => {
        if (!(part as Light).isLight) return;
        let shown = true;
        for (let at: Object3D | null = part; at; at = at.parent) shown &&= at.visible;
        found.push(shown);
      });
      return found;
    };
    expect(lights()).toEqual([true]);
    model.set(atLock(1).change);
    model.set((pose) => Object.assign(pose.island, { lit: 1, glow: 1 }));
    expect(lights()).toEqual([true]);
    for (const part of meshes(find(model.root, 'lamp'))) expect(part.castShadow).toBe(false);
  });

  it('lights the lamp only as it is lit, and turns its lens with the crank', () => {
    const model = island();
    const brightest = () => Math.max(...meshes(find(model.root, 'lamp')).map((part) => material(part).emissiveIntensity));
    expect(brightest()).toBeLessThan(1.1);
    expect(find(model.root, 'lens').rotation.y).toBe(0);
    model.set((pose) => Object.assign(pose.island, { lit: 1, crank: 5 }));
    expect(brightest()).toBeGreaterThan(3);
    expect(find(model.root, 'lens').rotation.y).toBeGreaterThan(0);
    expect(find(model.root, 'crank').rotation.z).toBe(-5);
  });

  it('has a step under each of his feet, where the rules climb', () => {
    const model = island();
    model.set((pose) => (pose.tower.cut = 1));
    const stair: Object3D[] = [];
    model.root.traverse((part) => {
      if (part.name === 'stair') stair.push(part);
    });
    const ray = new Raycaster();
    for (let flight = 0; flight < FLOORS; flight += 1) {
      const [from, to] = [stairAt(flight), stairAt(flight + 0.999)];
      for (let i = 1; i < STEPS; i += 1) {
        const top = floorY(flight) + i * STAIR.rise;
        ray.set(new Vector3(lerp(from.x, to.x, i / STEPS), top + 0.2, from.z), new Vector3(0, -1, 0));
        const [hit] = ray.intersectObjects(stair);
        expect(hit!.point.y).toBeGreaterThan(top - 0.02);
        expect(hit!.point.y).toBeLessThan(top + 0.001);
      }
    }
  });

  it('keeps the rail and the stair inside the tower, under the gallery', () => {
    const model = island();
    model.set((pose) => (pose.tower.cut = 1));
    const around = new Box3().setFromObject(find(model.root, 'rail'));
    expect(around.max.y).toBeLessThan(TOWER.gallery - 0.1);
    for (const x of [around.min.x, around.max.x]) expect(Math.abs(x - PLACES.lighthouse)).toBeLessThan(TOWER.foot);
  });

  it('winds the weight up as the crank turns, behind the stair and within the wall, and lets it down only unseen', () => {
    const model = island();
    const weight = find(model.root, 'weight');
    const turned = (cut: number, crank: number) => {
      model.set((pose) => {
        pose.tower.cut = cut;
        pose.island.crank = crank;
      });
      return weight.position.y;
    };
    expect(turned(0, 7)).toBeCloseTo(CLOCK.low);
    let last = turned(1, 7);
    for (let crank = 8; crank < 400; crank += 9) {
      const now = turned(1, crank);
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now).toBeLessThanOrEqual(CLOCK.high);
      last = now;
      // Behind the treads, and clear of the wall.
      expect(new Box3().setFromObject(weight, true).max.z).toBeLessThan(stairAt(0).z - 0.21);
      expect(beyondWall(weight)).toBeLessThan(0);
    }
    expect(last).toBeGreaterThan(CLOCK.high - 0.1);
    expect(turned(0, 400)).toBeCloseTo(CLOCK.low);
  });

  it('hangs its clock on the wall, not through it, clear of where the panels hang', () => {
    const model = island();
    model.set((pose) => (pose.tower.cut = 1));
    const clockwork = find(model.root, 'clockwork');
    expect(beyondWall(clockwork)).toBeLessThan(0);
    expect(new Box3().setFromObject(clockwork, true).max.x).toBeLessThan(PLACES.lighthouse - PANEL.size / 2);
  });
});

describe('the puzzles drawn', () => {
  it('stand where a click looks for them', () => {
    const model = island();
    for (const [floor, name] of ['shutter', 'peg', 'candle'].entries()) {
      const { lock, change } = atLock(floor);
      model.set(change);
      for (let piece = 0; piece < piecesOf(lock); piece += 1) {
        const part = find(model.root, `${name}${piece}`);
        const at = part.getWorldPosition(new Vector3());
        expect(part.visible).toBe(true);
        expect(pieceAt(lock, at.x - PLACES.lighthouse, at.y - panelY(floor))?.piece).toBe(piece);
        expect(Math.abs(at.z - PANEL.z)).toBeLessThan(0.15);
      }
    }
  });

  it('come and go with their panel', () => {
    const model = island();
    const panel = find(model.root, 'shutter0').parent!.parent as Group;
    model.set(atLock(0).change);
    expect(panel.visible).toBe(true);
    model.set((pose) => {
      atLock(0).change(pose);
      pose.tower.shown = 0.4;
    });
    const fading = meshes(panel).map((part) => part.material as Material).filter((each) => each.type === 'MeshStandardMaterial');
    for (const each of fading) expect(each.opacity).toBeCloseTo(0.4);
    model.set();
    expect(panel.visible).toBe(false);
  });
});

describe('the coats of paint and light', () => {
  /** The standard shader as a material changes it before it is compiled. */
  const compiled = (material: MeshStandardMaterial) => {
    const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader as Parameters<MeshStandardMaterial['onBeforeCompile']>[0], {} as WebGLRenderer);
    return shader.fragmentShader;
  };

  it('find their places in three.js’s shader, and keep their programs apart', () => {
    const paint = painted(new MeshStandardMaterial(), 0.3);
    expect(compiled(paint)).toContain('diffuseColor.rgb *= mix(textureLod(map, vMapUv, 16.0).rgb');
    expect(compiled(paint)).toContain('totalEmissiveRadiance *= mix(textureLod(emissiveMap');
    const rock = dimmed(caustics(new MeshStandardMaterial({ vertexColors: true }), { value: 0 }));
    expect(compiled(rock)).toContain('totalEmissiveRadiance *= vColor.rgb;');
    expect(compiled(rock)).toContain('uSeaTime');
    expect(new Set([paint, rock, painted(new MeshStandardMaterial(), 0.6)].map((each) => each.customProgramCacheKey())).size).toBe(3);
  });
});

describe('the island', () => {
  it('has rocks as deep in their beds as the rules lay them', () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const lump = crag(1, seed * 13, seed % 2 ? 1 : 9, 0, new Color('#808080'));
      lump.computeBoundingBox();
      expect(lump.boundingBox!.min.y).toBeLessThan(-ROCK_SOLE);
    }
  });

  it('paints its rocks the colour of stone, not white', () => {
    const stone = new Color('#646a71');
    const shade = crag(1, 5, 6, 1, stone).attributes.color!;
    for (let i = 0; i < shade.count; i += 1) {
      expect(shade.getX(i)).toBeLessThan(stone.r * 1.4);
      expect(shade.getX(i) / shade.getZ(i)).toBeCloseTo(stone.r / stone.b, 4);
    }
  });

  it('is light enough to be drawn again for its shadows', () => {
    const triangles = meshes(island().root).reduce((all, part) => all + (part.geometry.index?.count ?? part.geometry.attributes.position!.count) / 3, 0);
    expect(triangles).toBeLessThan(130_000);
  });
});
