/** How a photographed surface is laid, and what takes part in the shadows. */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { solid } from '../models/materials';
import { tiled } from '../models/surfaces';

describe('a surface laid by size', () => {
  it('repeats as often as its tile fits, on whichever way each face turns', () => {
    const geometry = tiled(new BoxGeometry(4, 1, 2), 2);
    const { position, normal, uv } = geometry.attributes;
    const span = (axis: 'x' | 'y' | 'z', side: number) => {
      const [u, v] = [[] as number[], [] as number[]];
      for (let i = 0; i < position!.count; i += 1) {
        if (normal![axis === 'x' ? 'getX' : axis === 'y' ? 'getY' : 'getZ'](i) !== side) continue;
        u.push(uv!.getX(i));
        v.push(uv!.getY(i));
      }
      return [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)];
    };
    expect(span('z', 1)).toEqual([2, 0.5]);
    expect(span('y', 1)).toEqual([2, 1]);
    expect(span('x', 1)).toEqual([1, 0.5]);
  });
});

describe('shadows', () => {
  it('are cast and taken by what is solid, and by nothing see-through or set apart', () => {
    const wood = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    const glass = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ transparent: true }));
    const flame = new Mesh(new BoxGeometry(), new ShaderMaterial());
    const lantern = new Group();
    const frame = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    lantern.add(frame);
    lantern.userData.noShadow = true;
    const root = new Group();
    root.add(wood, glass, flame, lantern);
    solid(root);
    expect([wood.castShadow, wood.receiveShadow]).toEqual([true, true]);
    for (const other of [glass, flame, frame]) expect([other.castShadow, other.receiveShadow]).toEqual([false, false]);
  });
});
