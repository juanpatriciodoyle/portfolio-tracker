/** The friends, the rare sights, the crab and the key cue: what can be checked of them without a screen. */
import { Box3, InstancedMesh, Matrix4, Mesh, type Object3D, type ShaderMaterial, type Sprite, Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GHOST_LAMPS, newPose } from '../../../../lib/sea/pose';
import { RESCUE } from '../../../../lib/sea/rescue';
import { makeCrab } from '../models/crab';
import { makeCue } from '../models/cue';
import { makeFriends } from '../models/friends';
import { palette } from '../models/materials';
import { GHOST_LAMP_SPOTS, makeSights, WHALE_BACK } from '../models/sights';
import './openClay';

vi.mock('../models/materials', async (original) => {
  const actual = await original<typeof import('../models/materials')>();
  const { CanvasTexture } = await import('three');
  // No canvas here to paint on.
  const blank = () => new CanvasTexture({} as HTMLCanvasElement);
  return { ...actual, paint: blank, grain: blank, planks: blank };
});

const halo = new Texture();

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

const opacityOf = (part: Object3D): number => ((part as Sprite | Mesh).material as { opacity: number }).opacity;

/** Every place, turn and point of every shape under `root` is a number. */
function expectSound(root: Object3D): void {
  const bad: string[] = [];
  root.updateMatrixWorld(true);
  root.traverse((part) => {
    if (!part.matrixWorld.elements.every(Number.isFinite)) bad.push(`${part.name || part.type}: its place`);
    for (const [name, attribute] of Object.entries((part as Mesh).geometry?.attributes ?? {})) {
      if (!Array.from(attribute.array as ArrayLike<number>).every(Number.isFinite)) bad.push(`${part.name || part.type}: ${name}`);
    }
    if (part instanceof InstancedMesh && !Array.from(part.instanceMatrix.array).every(Number.isFinite)) bad.push(`${part.name}: instances`);
  });
  expect(bad).toEqual([]);
}

describe('the friends', () => {
  const colors = palette();

  const all = (alpha: number, yaw = 0) => {
    const pose = newPose();
    pose.time = 12.3;
    Object.assign(pose.friends.dog, { x: 60, y: 0.3, z: 0.35, yaw, alpha, bark: 1, crate: 1 });
    Object.assign(pose.friends.turtle, { x: 62, y: -0.1, z: 0.4, yaw, alpha, net: 1, swim: 2 });
    Object.assign(pose.friends.fisher, { x: 64, y: 0, z: -1.7, yaw, alpha, lamp: 1 });
    return pose;
  };

  it('are drawn only while their alpha lasts, facing either way', () => {
    const model = makeFriends(colors, halo);
    for (const yaw of [0, Math.PI]) {
      model.set(all(1, yaw));
      for (const name of ['dog', 'turtle', 'fisher']) expect(shown(find(model.root, name))).toBe(true);
      expectSound(model.root);
      model.set(all(0, yaw));
      for (const name of ['dog', 'turtle', 'fisher']) expect(shown(find(model.root, name))).toBe(false);
      expectSound(model.root);
    }
  });

  it('floats the dog’s crate under it, only while it is on it, and jerks its head up as it barks', () => {
    const model = makeFriends(colors, halo);
    const pose = all(1);
    pose.friends.dog.bark = 0;
    model.set(pose);
    model.root.updateMatrixWorld(true);
    const crate = new Box3().setFromObject(find(model.root, 'crate'));
    // Its lid where the dog sits, its foot a little under the water that is 0.3 below that.
    expect(crate.max.y).toBeLessThan(pose.friends.dog.y + 0.08);
    expect(crate.min.y).toBeLessThan(pose.friends.dog.y - 0.3);
    const quiet = find(model.root, 'dog-head').rotation.z;
    pose.friends.dog.bark = 1;
    pose.friends.dog.crate = 0;
    model.set(pose);
    expect(find(model.root, 'dog-head').rotation.z - quiet).toBeGreaterThan(0.4);
    expect(shown(find(model.root, 'crate'))).toBe(false);
  });

  it('takes the net off the turtle once it is cut', () => {
    const model = makeFriends(colors, halo);
    const pose = all(1);
    model.set(pose);
    expect(shown(find(model.root, 'net'))).toBe(true);
    pose.friends.turtle.net = 0;
    model.set(pose);
    expect(shown(find(model.root, 'net'))).toBe(false);
    expect(shown(find(model.root, 'turtle'))).toBe(true);
  });

  it('keeps the fisherman’s lamp dark until it is lit, hung where the light is aimed', () => {
    const model = makeFriends(colors, halo);
    const pose = all(1);
    pose.time = 0;
    pose.friends.fisher.lamp = 0;
    model.set(pose);
    expect(opacityOf(find(model.root, 'lamp-glow'))).toBe(0);
    pose.friends.fisher.lamp = 1;
    model.set(pose);
    expect(opacityOf(find(model.root, 'lamp-glow'))).toBeGreaterThan(0.8);
    model.root.updateMatrixWorld(true);
    const at = find(model.root, 'lamp-glass').getWorldPosition(new Vector3());
    expect(Math.abs(at.x - pose.friends.fisher.x)).toBeLessThan(0.05);
    expect(Math.abs(at.y - pose.friends.fisher.y - RESCUE.height.fisher)).toBeLessThan(0.05);
  });
});

describe('the rare sights', () => {
  const all = (alpha: number) => {
    const pose = newPose();
    pose.time = 4.2;
    Object.assign(pose.sights.whale, { x: 50, y: -0.5, z: -0.25, yaw: 0, alpha, blow: 1 });
    Object.assign(pose.sights.ghost, { x: 72, y: 0, z: -7, alpha });
    Object.assign(pose.sights.meteors, { x: 40, alpha, time: 3 });
    return pose;
  };
  const names = ['whale', 'ghost', 'meteors'];

  it('are drawn only while their alpha lasts', () => {
    const model = makeSights(halo);
    model.set(all(1));
    for (const name of names) expect(shown(find(model.root, name))).toBe(true);
    expectSound(model.root);
    model.set(all(0));
    for (const name of names) expect(shown(find(model.root, name))).toBe(false);
    expectSound(model.root);
  });

  it('holds the whale’s back flat and as high as it says, and blows only while blowing', () => {
    const model = makeSights(halo);
    const pose = all(1);
    model.set(pose);
    model.root.updateMatrixWorld(true);
    const back = find(model.root, 'whale-body') as Mesh;
    const points = back.geometry.attributes.position!;
    const point = new Vector3();
    // The highest of it under each metre of the boat.
    for (let from = -2.3; from < 2.5; from += 0.5) {
      let highest = -Infinity;
      for (let i = 0; i < points.count; i += 1) {
        point.fromBufferAttribute(points, i).applyMatrix4(back.matrixWorld);
        if (point.x - pose.sights.whale.x >= from && point.x - pose.sights.whale.x < from + 0.5) highest = Math.max(highest, point.y);
      }
      expect(Math.abs(highest - (pose.sights.whale.y + WHALE_BACK))).toBeLessThan(0.08);
    }
    expect(shown(find(model.root, 'spout'))).toBe(true);
    pose.sights.whale.blow = 0;
    model.set(pose);
    expect(shown(find(model.root, 'spout'))).toBe(false);
  });

  it('lights the ghost ship’s lamps one by one', () => {
    expect(GHOST_LAMP_SPOTS).toHaveLength(GHOST_LAMPS);
    const model = makeSights(halo);
    const pose = all(1);
    const glows: Object3D[] = [];
    model.root.traverse((part) => {
      if (part.name === 'ghost-lamp') glows.push(part);
    });
    expect(glows).toHaveLength(GHOST_LAMPS);
    for (let lit = 0; lit <= GHOST_LAMPS; lit += 1) {
      pose.sights.ghost.lamps.forEach((_, i) => (pose.sights.ghost.lamps[i] = i < lit ? 1 : 0));
      model.set(pose);
      expect(glows.map((glow) => opacityOf(glow) > 0.5)).toEqual(glows.map((_, i) => i < lit));
    }
  });

  it('rains stars by its own time alone, in the sky, none seen to jump', () => {
    const model = makeSights(halo);
    const pose = all(1);
    const streaks = find(model.root, 'streaks') as InstancedMesh;
    const matrix = new Matrix4();
    const read = () =>
      Array.from({ length: streaks.count }, (_, i) => {
        streaks.getMatrixAt(i, matrix);
        return { at: new Vector3().setFromMatrixPosition(matrix), bright: streaks.instanceColor!.getX(i) };
      });
    let before: ReturnType<typeof read> | null = null;
    let most = 0;
    let lowest = Infinity;
    const lit = new Set<number>();
    for (let frame = 0; frame < 480; frame += 1) {
      pose.sights.meteors.time = frame / 60;
      model.set(pose);
      const now = read();
      now.forEach((star, i) => {
        if (star.bright < 0.03) return;
        lit.add(i);
        lowest = Math.min(lowest, star.at.y);
        if (before && before[i]!.bright >= 0.03) most = Math.max(most, star.at.distanceTo(before[i]!.at));
      });
      before = now;
    }
    expect(lit.size).toBe(streaks.count);
    expect(lowest).toBeGreaterThan(0);
    // No further in a frame than the fastest of them flies.
    expect(most).toBeLessThan(0.5);
    pose.time += 100;
    model.set(pose);
    expect(read()).toEqual(before);
  });
});

describe('the crab', () => {
  const at = (alpha: number, claws = 0, stride = 0) => {
    const pose = newPose();
    Object.assign(pose.crab, { x: 40, y: -6.1, z: 0.3, yaw: 0.25, claws, stride, alpha });
    return pose;
  };

  it('is drawn only while its alpha lasts, its feet on the bed', () => {
    const model = makeCrab();
    model.set(at(1));
    expect(shown(model.root)).toBe(true);
    expectSound(model.root);
    const box = new Box3().setFromObject(model.root);
    // Its place is 0.1 above the sand.
    expect(Math.abs(box.min.y - (-6.1 - 0.1))).toBeLessThan(0.06);
    model.set(at(0));
    expect(shown(model.root)).toBe(false);
  });

  it('lifts its claws, and walks its legs', () => {
    const model = makeCrab();
    const claws = () => {
      const found: number[] = [];
      model.root.updateMatrixWorld(true);
      model.root.traverse((part) => {
        if (part.name === 'claw') found.push(part.getWorldPosition(new Vector3()).y);
      });
      return found;
    };
    model.set(at(1, 0));
    const low = claws();
    model.set(at(1, 1));
    const high = claws();
    expect(low).toHaveLength(2);
    high.forEach((height, i) => expect(height - low[i]!).toBeGreaterThan(0.2));
    const legs = () => {
      const found: number[] = [];
      model.root.traverse((part) => {
        if (part instanceof InstancedMesh) found.push(...part.instanceMatrix.array);
      });
      return found;
    };
    model.set(at(1, 0, 0));
    const still = legs();
    model.set(at(1, 0, 1.5));
    expect(legs()).not.toEqual(still);
    expectSound(model.root);
  });
});

describe('the key cue', () => {
  it('darkens all but the thing, over everything, only while a key is shown', () => {
    const model = makeCue();
    const pose = newPose();
    model.set(pose);
    expect(shown(model.root)).toBe(false);
    pose.time = 7.5;
    Object.assign(pose.cue, { x: 30, y: -0.4, z: 0.2, alpha: 1 });
    model.set(pose);
    expect(shown(model.root)).toBe(true);
    expectSound(model.root);
    const veil = find(model.root, 'cue-veil') as Mesh;
    const material = veil.material as ShaderMaterial;
    expect(material.transparent).toBe(true);
    expect(material.depthTest).toBe(false);
    expect(veil.renderOrder).toBeGreaterThan(90);
    expect(material.uniforms.uAt!.value).toEqual(new Vector3(30, -0.4, 0.2));
    expect(material.uniforms.uAlpha!.value).toBe(1);
    expect(material.uniforms.uTime!.value).toBe(7.5);
  });
});
