/** What can be checked of the drawing without a screen. */
import { Box3, Quaternion, Vector3, type Color } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bedHeight } from '../../../../lib/sea/ground';
import { figurePose, newPose } from '../../../../lib/sea/pose';
import * as rig from '../../../../lib/sea/rig';
import { REEF } from '../../../../lib/sea/threats/reef';
import { BORE_WIDTH, LEAN, WAVES, waveHeight } from '../../../../lib/sea/water';
import { clayGeometry, sculpted } from '../models/clay';
import { BONES, CLAY, KIND_OF, SCULPTED, type Clay } from '../models/clayShape';
import { makePerson } from '../models/person';
import { palette } from '../models/materials';
import { makeLowTide } from '../models/reef';
import { waveUniforms } from '../water';
import './openClay';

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
  it('leaves no reef hanging in the water wherever it lies', () => {
    const model = makeLowTide();
    const pose = newPose();
    for (let at = 20; at < 120; at += 3.7) {
      pose.weather.reefs.forEach((reef, index) => Object.assign(reef, { x: at + index * 9, alpha: 1 }));
      model.set(pose);
      model.root.updateMatrixWorld(true);
      // The pillars themselves, not the rubble round them.
      for (const reef of model.root.children) {
        const box = new Box3().setFromObject(reef.children[0]!);
        const middle = box.getCenter(new Vector3());
        expect(box.min.y).toBeLessThan(bedHeight(middle.x, middle.z));
      }
    }
  });

  it('raises each tip to where the rules say it stands', () => {
    const model = makeLowTide();
    model.set(newPose());
    model.root.updateMatrixWorld(true);
    for (const reef of model.root.children) {
      // The crown and the pillar, not the rubble at the foot.
      const top = Math.max(...reef.children.slice(0, 2).map((part) => new Box3().setFromObject(part).max.y));
      expect(Math.abs(top - REEF.tip)).toBeLessThan(0.2);
    }
  });
});

describe('the people in clay', () => {
  it('were sculpted to the builds they are posed with: run scripts/sculpt-people.mjs after changing one', () => {
    for (const kind of SCULPTED) expect(sculpted(kind).build).toEqual(rig.BUILDS[KIND_OF[kind]]);
  });

  it('are whole, and every vertex of a body follows its joints entirely', () => {
    const paints = Object.fromEntries(CLAY.map((each) => [each, palette().fair])) as Record<Clay, Color>;
    for (const kind of SCULPTED) {
      for (const part of sculpted(kind).parts) {
        const geometry = clayGeometry(part, paints);
        expect(Math.max(...geometry.index!.array)).toBe(part.vertices - 1);
        if (part.name !== 'body') continue;
        const [joints, weights] = [geometry.attributes.skinIndex!, geometry.attributes.skinWeight!];
        for (let i = 0; i < part.vertices; i += 1) {
          expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1, 5);
          expect(Math.max(joints.getX(i), joints.getY(i))).toBeLessThan(BONES.length);
        }
      }
    }
  });
});

describe('the family', () => {
  const colors = palette();

  it('can mark the father, and never either of the girls', () => {
    expect(makePerson('father', colors, colors.tee).wound).toBeDefined();
    for (const clothes of [colors.green, colors.amber]) expect(makePerson('twin', colors, clothes).wound).toBeUndefined();
    expect(makePerson('mother', colors, colors.dress).wound).toBeUndefined();
  });

  it('has the girls at about six tenths of their father’s height', () => {
    const tall = (kind: 'father' | 'twin') => {
      const person = makePerson(kind, colors, colors.tee);
      person.set(figurePose());
      person.root.updateMatrixWorld(true);
      return new Box3().setFromObject(person.root).getSize(new Vector3()).y;
    };
    const ratio = tall('twin') / tall('father');
    expect(ratio).toBeGreaterThan(0.58);
    expect(ratio).toBeLessThan(0.64);
  });

  it('keeps the girls’ heads level with the horizon whatever the boat does, but in a hurricane', () => {
    const girl = makePerson('twin', colors, colors.green);
    const standing = figurePose();
    const up = (angles: rig.Angles, yaw: number, roll: number) => {
      const joints = Object.fromEntries(rig.JOINTS.map((joint) => [joint, angles[joint] ?? 0])) as Record<rig.Joint, number>;
      girl.set({ ...standing, ...joints, yaw, roll });
      girl.root.updateMatrixWorld(true);
      return new Vector3(0, 1, 0).applyQuaternion(girl.head.getWorldQuaternion(new Quaternion()));
    };
    for (const form of [rig.seated(0.14), rig.gripping(0.14), rig.cowering(0.14), rig.leaping(0.14)]) {
      for (const yaw of [-0.5, Math.PI + 0.5]) {
        for (const roll of [-0.15, 0, 0.15]) expect(up(form, yaw, roll).y).toBeGreaterThan(Math.cos(0.03));
      }
    }
    expect(up(rig.huddled(0.14), -0.5, 0).y).toBeLessThan(Math.cos(0.3));
  });
});
