/** What can be checked of the drawing without a screen. */
import { Box3, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bedHeight } from '../../../../lib/sea/ground';
import { newPose } from '../../../../lib/sea/pose';
import { BORE_WIDTH, LEAN, WAVES, waveHeight } from '../../../../lib/sea/water';
import { makePerson } from '../models/person';
import { palette } from '../models/materials';
import { makeLowTide } from '../models/reef';
import { waveUniforms } from '../water';

vi.mock('../models/materials', async (original) => {
  const actual = await original<typeof import('../models/materials')>();
  const { CanvasTexture } = await import('three');
  // No canvas here to paint on.
  const blank = () => new CanvasTexture({} as HTMLCanvasElement);
  return { ...actual, paint: blank, grain: blank, planks: blank };
});

describe('the water drawn', () => {
  it('is the water ridden: the shader is given the same swells', () => {
    const uniforms = waveUniforms();
    const [x, z, time] = [12.3, 0, 7.7];
    const { uHeight, uNumber, uSpeed, uStart, uLean, uCrest } = uniforms;
    let height = 0;
    for (const axis of ['x', 'y', 'z'] as const) {
      const phase = uNumber.value[axis] * (x + uLean.value * z + uSpeed.value[axis] * time) + uStart.value[axis];
      height += uHeight.value[axis] * (Math.sin(phase) - uCrest.value * Math.cos(2 * phase));
    }
    expect(height).toBeCloseTo(waveHeight(x, z, time));
    expect(uLean.value).toBe(LEAN);
    expect(uniforms.uBore.value.z).toBe(BORE_WIDTH);
    expect(WAVES).toHaveLength(3);
  });
});

describe('a low tide drawn', () => {
  it('leaves no reef, nor the wreck, hanging in the water wherever they lie', () => {
    const model = makeLowTide();
    const pose = newPose();
    for (let at = 20; at < 120; at += 3.7) {
      pose.weather.reefs.forEach((reef, index) => Object.assign(reef, { x: at + index * 9, alpha: 1 }));
      Object.assign(pose.weather.wreck, { x: at, snag: at + 1.4, alpha: 1 });
      model.set(pose);
      model.root.updateMatrixWorld(true);
      // The three pillars themselves, not the rubble round them; then the wreck and the stump its chain is caught on.
      const [first, second, third, wreck, stump] = model.root.children;
      for (const part of [first!.children[0]!, second!.children[0]!, third!.children[0]!, wreck!, stump!.children[0]!]) {
        const box = new Box3().setFromObject(part);
        const middle = box.getCenter(new Vector3());
        expect(box.min.y).toBeLessThan(bedHeight(middle.x, middle.z));
      }
    }
  });
});

describe('the family', () => {
  const colors = palette();

  it('can mark the father, and never either of the girls', () => {
    expect(makePerson('father', colors, colors.shirt).wound).toBeDefined();
    for (const clothes of [colors.green, colors.amber]) expect(makePerson('twin', colors, clothes).wound).toBeUndefined();
    expect(makePerson('mother', colors, colors.dress).wound).toBeUndefined();
  });

  it('has the girls at about six tenths of their father’s height', () => {
    const tall = (kind: 'father' | 'twin') => {
      const person = makePerson(kind, colors, colors.shirt);
      person.set({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, hair: 0, skirt: 0, lean: 0, nod: 0, armL: 0, elbowL: 0, armR: 0, elbowR: 0, legL: 0, kneeL: 0, legR: 0, kneeR: 0, drop: 0 });
      person.root.updateMatrixWorld(true);
      return new Box3().setFromObject(person.root).getSize(new Vector3()).y;
    };
    const ratio = tall('twin') / tall('father');
    expect(ratio).toBeGreaterThan(0.58);
    expect(ratio).toBeLessThan(0.64);
  });
});
